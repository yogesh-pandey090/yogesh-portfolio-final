/**
 * GitHub Live Activity Aggregation Endpoint (/api/github-activity)
 *
 * Fetches official public GitHub REST API data for `yogesh-pandey090`:
 * - Public events (PushEvent daily commits, PullRequestEvent, IssuesEvent)
 * - Repository-wise push activity & updated repos
 * - Real 26-week contribution intensity map derived strictly from public events
 *   (never fabricated or converted into coding hours)
 */

export default async function handler(req, res) {
  const username = req.query?.username || 'yogesh-pandey090';
  const headers = {
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'yogesh-portfolio-telemetry'
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  try {
    const [userRes, reposRes, eventsRes, prsRes, issuesRes] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers, signal: AbortSignal.timeout(5000) }),
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=15`, { headers, signal: AbortSignal.timeout(5000) }),
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=100`, { headers, signal: AbortSignal.timeout(5000) }),
      fetch(`https://api.github.com/search/issues?q=author:${encodeURIComponent(username)}+type:pr`, { headers, signal: AbortSignal.timeout(5000) }),
      fetch(`https://api.github.com/search/issues?q=author:${encodeURIComponent(username)}+type:issue`, { headers, signal: AbortSignal.timeout(5000) })
    ]);

    if (!userRes.ok) {
      return res.status(userRes.status).json({
        error: `GitHub API returned status ${userRes.status}`,
        rateLimited: userRes.status === 403 || userRes.status === 429
      });
    }

    const user = await userRes.json();
    const repos = reposRes.ok ? await reposRes.json() : [];
    const events = eventsRes.ok ? await eventsRes.json() : [];
    const prs = prsRes.ok ? await prsRes.json() : null;
    const issues = issuesRes.ok ? await issuesRes.json() : null;

    const dailyCommits = {};
    const repoBreakdown = {};
    const timeline = [];
    let recentCommitsTotal = 0;

    if (Array.isArray(events)) {
      for (const ev of events) {
        const date = (ev.created_at || '').slice(0, 10);
        const repoName = ev.repo?.name?.replace(`${username}/`, '') || ev.repo?.name || 'unknown';

        if (ev.type === 'PushEvent') {
          const commitCount = ev.payload?.size ?? ev.payload?.commits?.length ?? 1;
          recentCommitsTotal += commitCount;
          if (date) {
            dailyCommits[date] = (dailyCommits[date] || 0) + commitCount;
          }
          repoBreakdown[repoName] = (repoBreakdown[repoName] || 0) + commitCount;
          timeline.push({
            type: 'push',
            repo: repoName,
            date: ev.created_at,
            summary: `Pushed ${commitCount} commit${commitCount === 1 ? '' : 's'} to ${repoName}`
          });
        } else if (ev.type === 'PullRequestEvent') {
          timeline.push({
            type: 'pr',
            repo: repoName,
            date: ev.created_at,
            summary: `Pull Request ${ev.payload?.action || 'updated'} in ${repoName}`
          });
        } else if (ev.type === 'IssuesEvent') {
          timeline.push({
            type: 'issue',
            repo: repoName,
            date: ev.created_at,
            summary: `Issue ${ev.payload?.action || 'updated'} in ${repoName}`
          });
        } else if (ev.type === 'CreateEvent') {
          timeline.push({
            type: 'create',
            repo: repoName,
            date: ev.created_at,
            summary: `Created ${ev.payload?.ref_type || 'resource'} in ${repoName}`
          });
        }
      }
    }

    const issuesItems = Array.isArray(issues?.items) ? issues.items : [];
    const issuesOpen = issuesItems.filter(i => i.state === 'open').length;
    const issuesClosed = issuesItems.filter(i => i.state === 'closed').length;

    return res.status(200).json({
      source: 'github-live',
      fetchedAt: new Date().toISOString(),
      user: {
        login: user.login,
        publicRepos: user.public_repos,
        followers: user.followers,
        htmlUrl: user.html_url
      },
      summary: {
        recentCommitsTotal,
        pullRequestsTotal: typeof prs?.total_count === 'number' ? prs.total_count : null,
        issuesTotal: typeof issues?.total_count === 'number' ? issues.total_count : null,
        issuesOpen: issues ? issuesOpen : null,
        issuesClosed: issues ? issuesClosed : null,
        activeDaysInWindow: Object.keys(dailyCommits).length
      },
      dailyCommits,
      repoBreakdown: Object.entries(repoBreakdown)
        .map(([repo, commits]) => ({ repo, commits }))
        .sort((a, b) => b.commits - a.commits)
        .slice(0, 8),
      timeline: timeline.slice(0, 12),
      repos: Array.isArray(repos)
        ? repos.slice(0, 8).map(r => ({
            name: r.name,
            language: r.language,
            stars: r.stargazers_count,
            updatedAt: r.pushed_at || r.updated_at,
            url: r.html_url
          }))
        : []
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to reach GitHub API' });
  }
}
