// Fetches the numbers the profile shows and keeps the last good value of anything that fails.
// GITHUB_TOKEN=... node scripts/refresh.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../live.json', import.meta.url);
const { login } = JSON.parse(readFileSync(new URL('../profile.json', import.meta.url), 'utf8'));
const live = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};

async function json(url, init = {}) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.json();
}

const sources = {
  async year() {
    const query = `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar {
      totalContributions weeks { contributionDays { date contributionCount } } } } } }`;
    const { data } = await json('https://api.github.com/graphql', {
      method: 'POST',
      body: JSON.stringify({ query, variables: { login } }),
      headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'profile-refresh' }
    });
    const { totalContributions, weeks } = data.user.contributionsCollection.contributionCalendar;
    const days = weeks.flatMap(week => week.contributionDays);
    if (days.length < 300) throw new Error('contribution calendar is incomplete');
    return { total: totalContributions, from: days[0].date, days: days.map(day => day.contributionCount) };
  },
  async downloads() {
    // npm caps a range at 18 months, so ask year by year.
    const today = new Date().toISOString().slice(0, 10);
    let sum = 0;
    for (let year = 2026; year <= Number(today.slice(0, 4)); year++) {
      const from = year === 2026 ? '2026-02-28' : `${year}-01-01`, to = `${year}-12-31` < today ? `${year}-12-31` : today;
      const { downloads } = await json(`https://api.npmjs.org/downloads/range/${from}:${to}/@draht/coding-agent`);
      sum += downloads.reduce((total, day) => total + day.downloads, 0);
    }
    // A cumulative count never falls. If it does, npm has not finished counting.
    return Math.max(sum, live.downloads ?? 0);
  }
};

const names = Object.keys(sources);
const results = await Promise.allSettled(names.map(name => sources[name]()));
results.forEach((result, i) => {
  if (result.status === 'fulfilled') live[names[i]] = result.value;
  else console.warn(`::warning::${names[i]} not refreshed: ${result.reason.message}`);
});
if (results.every(result => result.status === 'rejected')) process.exit(1);
writeFileSync(file, JSON.stringify(live) + '\n');
console.log(names.map(name => `${name}: ${name === 'year' ? live.year?.total : live[name]}`).join(', '));
