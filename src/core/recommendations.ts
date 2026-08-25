/**
 * Cost-saving recommendations derived from the latest snapshot.
 * Estimates are indicative, not exact — surfaced with clear caveats in the UI.
 */

import type { MonitorSnapshot } from './storage/snapshots';
import type { PlanRates } from './pricing';
import { formatCurrency } from '../shared/format';

export interface Recommendation {
  id: string;
  kind: 'compute-suspend' | 'branches' | 'idle-project' | 'top-driver' | 'trend';
  severity: 'savings' | 'info';
  title: string;
  detail: string;
  /** Indicative monthly saving if acted upon. */
  estimatedSavingsUsd?: number;
  projectId?: string;
  /** Console deep-link for the affected project. */
  consoleUrl?: string;
}

function projectUrl(projectId: string): string {
  return `https://console.neon.tech/app/projects/${projectId}`;
}

/** Latest branch count for a project: metric = branch-hours/day → count = value ÷ 24. */
export function branchCount(snapshot: MonitorSnapshot, projectId: string): number {
  const project = snapshot.consumption.find((p) => p.project_id === projectId);
  if (!project) return 0;
  let last = 0;
  for (const period of project.periods) {
    for (const tf of period.consumption) {
      const v = tf.metrics.find((m) => m.metric_name === 'extra_branches_month')?.value;
      if (v !== undefined) last = v;
    }
  }
  return last / 24;
}

/**
 * Detects compute that effectively runs 24/7: on most of the last 7 days the
 * daily CU-seconds are close to the autoscaling minimum × 24h — i.e. the
 * endpoint never scales to zero even though the plan supports it.
 */
function isAlwaysOn(snapshot: MonitorSnapshot, projectId: string): boolean {
  const project = snapshot.consumption.find((p) => p.project_id === projectId);
  if (!project) return false;
  const days = project.periods
    .flatMap((period) => period.consumption)
    .map((tf) => tf.metrics.find((m) => m.metric_name === 'compute_unit_seconds')?.value ?? 0)
    .filter((v) => v > 0)
    .slice(-7);
  if (days.length < 5) return false;
  const proj = snapshot.projects.find((p) => p.id === projectId);
  const minCu = proj?.default_endpoint_settings?.autoscaling_limit_min_cu ?? 0.25;
  const alwaysOnThreshold = 0.8 * minCu * 86_400;
  return days.filter((v) => v >= alwaysOnThreshold).length >= days.length - 2;
}

export function buildRecommendations(
  snapshot: MonitorSnapshot,
  rates: PlanRates,
  previousMonthTotal?: number,
): Recommendation[] {
  const recs: Recommendation[] = [];
  const costsById = new Map(snapshot.costs.projects.map((p) => [p.projectId, p]));
  const now = Date.now();

  // 1. Compute that effectively runs 24/7 (never scales to zero).
  for (const project of snapshot.projects) {
    const costs = costsById.get(project.id);
    const computeCost = costs?.byMetric.compute_unit_seconds ?? 0;
    if (computeCost > 1 && isAlwaysOn(snapshot, project.id)) {
      recs.push({
        id: `compute-suspend:${project.id}`,
        kind: 'compute-suspend',
        severity: 'savings',
        title: `"${project.name}" compute runs around the clock`,
        detail:
          `Daily compute stays at the autoscaling minimum almost every day, so the endpoint ` +
          `never scales to zero — ${formatCurrency(computeCost)} of compute so far this month. ` +
          `If traffic is intermittent, check the endpoint's "Suspend compute after inactivity" ` +
          `setting (e.g. 5 minutes); if traffic is genuinely continuous, consider lowering the ` +
          `autoscaling minimum CU instead.`,
        estimatedSavingsUsd: computeCost * 0.6, // conservative: assume ~60% idle share
        projectId: project.id,
        consoleUrl: projectUrl(project.id),
      });
    }
  }

  // 2. Branches beyond the free allowance.
  for (const project of snapshot.projects) {
    const branches = branchCount(snapshot, project.id);
    if (branches > rates.freeBranchesPerProject) {
      const billable = branches - rates.freeBranchesPerProject;
      const savings = billable * rates.extraBranchPerMonth;
      recs.push({
        id: `branches:${project.id}`,
        kind: 'branches',
        severity: 'savings',
        title: `"${project.name}" carries ${branches} branches (${billable} billable)`,
        detail:
          `Your plan includes ${rates.freeBranchesPerProject} free branches per project; each ` +
          `additional branch costs ${formatCurrency(rates.extraBranchPerMonth)}/month. Deleting ` +
          `stale branches (keep protected ones) saves ${formatCurrency(savings)}/month.`,
        estimatedSavingsUsd: savings,
        projectId: project.id,
        consoleUrl: `${projectUrl(project.id)}/branches`,
      });
    }
  }

  // 3. Idle projects that still incur cost.
  for (const project of snapshot.projects) {
    const costs = costsById.get(project.id);
    if (!costs || costs.projectedTotal < 1) continue;
    const idleMs = project.compute_last_active_at
      ? now - Date.parse(project.compute_last_active_at)
      : 0;
    if (idleMs > 14 * 86_400_000) {
      recs.push({
        id: `idle-project:${project.id}`,
        kind: 'idle-project',
        severity: 'savings',
        title: `"${project.name}" has been idle for ${Math.floor(idleMs / 86_400_000)} days`,
        detail:
          `No compute activity since ${new Date(project.compute_last_active_at!).toLocaleDateString()} ` +
          `but the project still projects ${formatCurrency(costs.projectedTotal)} this month ` +
          `(storage/branches). Delete or archive it if it is no longer needed.`,
        estimatedSavingsUsd: costs.projectedTotal,
        projectId: project.id,
        consoleUrl: projectUrl(project.id),
      });
    }
  }

  // 4. Biggest cost driver (informational).
  const top = [...snapshot.costs.projects].sort((a, b) => b.total - a.total)[0];
  if (top && top.total > 0) {
    const project = snapshot.projects.find((p) => p.id === top.projectId);
    const share = snapshot.costs.orgTotal > 0 ? (top.total / snapshot.costs.orgTotal) * 100 : 0;
    recs.push({
      id: `top-driver:${top.projectId}`,
      kind: 'top-driver',
      severity: 'info',
      title: `"${project?.name ?? top.projectId}" drives ${share.toFixed(0)}% of this month's cost`,
      detail:
        `${formatCurrency(top.total)} accrued so far, projected ` +
        `${formatCurrency(top.projectedTotal)} by month end. Focus optimization here first.`,
      projectId: top.projectId,
      consoleUrl: top.projectId ? projectUrl(top.projectId) : undefined,
    });
  }

  // 5. Month-over-month trend.
  if (previousMonthTotal !== undefined && previousMonthTotal > 0) {
    const projected = snapshot.costs.orgProjected;
    const change = ((projected - previousMonthTotal) / previousMonthTotal) * 100;
    if (Math.abs(change) >= 15) {
      const up = change > 0;
      recs.push({
        id: 'trend',
        kind: 'trend',
        severity: 'info',
        title: `Projected spend is ${Math.abs(change).toFixed(0)}% ${up ? 'higher' : 'lower'} than last month`,
        detail:
          `Last month: ${formatCurrency(previousMonthTotal)}, this month projected: ` +
          `${formatCurrency(projected)}.`,
      });
    }
  }

  return recs;
}
