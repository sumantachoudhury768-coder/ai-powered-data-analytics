// Deterministic startup SaaS subscription & customer retention sample dataset
// Includes numeric metrics, categorical segments, date column, realistic missingness,
// duplicate records, and statistical outliers to showcase every profiler capability.

const SEGMENTS = ['SMB', 'Mid-Market', 'Enterprise', 'Startup'] as const;
const PLANS = ['Starter', 'Growth', 'Scale'] as const;
const CHANNELS = ['Organic Search', 'Partner Referral', 'Paid Social', 'Direct Sales', 'Content'] as const;
const REGIONS = ['North America', 'Europe', 'Asia-Pacific', 'Latin America'] as const;

export function generateSampleCsvContent(): string {
  const header = [
    'account_id',
    'signup_date',
    'customer_segment',
    'subscription_plan',
    'acquisition_channel',
    'region',
    'monthly_recurring_revenue_usd',
    'active_users_30d',
    'support_tickets_90d',
    'onboarding_completion_pct',
    'nps_score',
    'contract_months',
    'churned_90d',
  ].join(',');

  const rows: string[] = [header];

  // Deterministic pseudo-random helper so sample CSV is reproducible
  let seed = 20260419;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const baseDate = new Date('2025-01-05T00:00:00Z');

  for (let i = 1; i <= 180; i++) {
    const id = `ACC-${String(1000 + i)}`;
    const dateOffsetDays = Math.floor(i * 2.1 + rand() * 3);
    const signup = new Date(baseDate.getTime() + dateOffsetDays * 86400000)
      .toISOString()
      .slice(0, 10);

    const segIdx = Math.floor(rand() * SEGMENTS.length);
    const segment = SEGMENTS[segIdx];

    const plan =
      segment === 'Enterprise'
        ? 'Scale'
        : segment === 'Mid-Market'
        ? rand() > 0.35
          ? 'Growth'
          : 'Scale'
        : rand() > 0.3
        ? 'Starter'
        : 'Growth';

    const channel = CHANNELS[Math.floor(rand() * CHANNELS.length)];
    const region = REGIONS[Math.floor(rand() * REGIONS.length)];

    let mrr =
      plan === 'Scale'
        ? Math.round(1800 + rand() * 2400)
        : plan === 'Growth'
        ? Math.round(450 + rand() * 650)
        : Math.round(99 + rand() * 160);

    // Inject 4 deliberate realistic enterprise outliers
    if (i === 28 || i === 74 || i === 131 || i === 162) {
      mrr = Math.round(9800 + rand() * 4500);
    }

    const activeUsers =
      plan === 'Scale'
        ? Math.round(45 + rand() * 140)
        : plan === 'Growth'
        ? Math.round(12 + rand() * 45)
        : Math.round(2 + rand() * 12);

    const supportTickets = Math.max(
      0,
      Math.round((rand() * 8) + (plan === 'Starter' ? 1 : 0))
    );

    const onboardingPct =
      i % 19 === 0
        ? '' // realistic missing values
        : String(Math.min(100, Math.max(25, Math.round(52 + rand() * 48))));

    const npsScore =
      i % 14 === 0
        ? '' // realistic missing survey responses
        : String(Math.round(Math.min(10, Math.max(1, 7.6 - supportTickets * 0.35 + (rand() - 0.5) * 3))));

    const contractMonths = plan === 'Scale' ? 12 : rand() > 0.45 ? 12 : 1;

    // Realistic churn signal correlated with low onboarding, high tickets, monthly contracts
    const churnRisk =
      (contractMonths === 1 ? 0.28 : 0.08) +
      (supportTickets >= 6 ? 0.32 : 0) +
      (onboardingPct !== '' && Number(onboardingPct) < 60 ? 0.25 : 0) +
      (activeUsers < 6 ? 0.14 : 0);
    const churned = rand() < churnRisk ? 'Yes' : 'No';

    const line = [
      id,
      signup,
      segment,
      plan,
      channel,
      region,
      String(mrr),
      String(activeUsers),
      String(supportTickets),
      onboardingPct,
      npsScore,
      String(contractMonths),
      churned,
    ].join(',');

    rows.push(line);

    // Inject 3 realistic exact duplicate records so duplicate detection is visibly demonstrated
    if (i === 40 || i === 95 || i === 150) {
      rows.push(line);
    }
  }

  return rows.join('\n');
}

export const SAMPLE_CSV_FILENAME = 'venture_saas_retention_sample.csv';

export function downloadSampleCsv(): void {
  const csv = generateSampleCsvContent();
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = SAMPLE_CSV_FILENAME;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
