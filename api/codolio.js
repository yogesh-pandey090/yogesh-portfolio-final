/**
 * Codolio Public Profile Integration Endpoint (/api/codolio)
 *
 * Strictly adheres to public/permitted profile access:
 * - No private endpoints, no undocumented auth bypasses, no credentials/tokens
 * - Inspects only public HTML OpenGraph / JSON-LD metadata when a public URL is supplied
 * - Reports unavailable metrics honestly rather than inventing statistics
 */

export default async function handler(req, res) {
  const rawUrl = (req.query?.url || process.env.CODOLIO_PROFILE_URL || 'https://codolio.com/profile/Yogeshhh').trim();

  if (!rawUrl) {
    return res.status(200).json({
      status: 'AWAITING_PROFILE',
      officialApiAvailable: false,
      profileUrl: null,
      message: 'Awaiting your public Codolio profile URL. Note: Codolio does not publish an official public REST API, so only publicly permitted profile metadata can be checked.',
      metrics: {
        totalDsaSolved: null,
        platformStats: null,
        difficultyBreakdown: null,
        contestRatings: null,
        githubStats: null,
        cScore: null,
        activity: null
      },
      lastSyncedAt: null
    });
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
    if (!['https:', 'http:'].includes(parsedUrl.protocol) || !parsedUrl.hostname.toLowerCase().includes('codolio.com')) {
      return res.status(400).json({ error: 'Invalid Codolio public profile URL.' });
    }
  } catch {
    return res.status(400).json({ error: 'Malformed Codolio URL.' });
  }

  try {
    const response = await fetch(parsedUrl.toString(), {
      method: 'GET',
      headers: {
        'Accept': 'text/html,application/xhtml+xml',
        'User-Agent': 'yogesh-portfolio-public-check'
      },
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      return res.status(200).json({
        status: 'UNAVAILABLE',
        officialApiAvailable: false,
        profileUrl: parsedUrl.toString(),
        message: `Codolio public page returned HTTP ${response.status}. Metrics remain unavailable without an official API.`,
        metrics: {
          totalDsaSolved: null,
          platformStats: null,
          difficultyBreakdown: null,
          contestRatings: null,
          githubStats: null,
          cScore: null,
          activity: null
        },
        lastSyncedAt: new Date().toISOString()
      });
    }

    const html = await response.text();
    const titleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
    const descMatch = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);

    return res.status(200).json({
      status: 'PROFILE_ONLY',
      officialApiAvailable: false,
      profileUrl: parsedUrl.toString(),
      publicTitle: titleMatch ? titleMatch[1] : null,
      publicDescription: descMatch ? descMatch[1] : null,
      message: 'Public profile reachable. Codolio does not expose an official public REST API; granular DSA/C-Score/contest metrics are marked unavailable rather than fabricated.',
      metrics: {
        totalDsaSolved: null,
        platformStats: null,
        difficultyBreakdown: null,
        contestRatings: null,
        githubStats: null,
        cScore: null,
        activity: null
      },
      lastSyncedAt: new Date().toISOString()
    });
  } catch (err) {
    return res.status(200).json({
      status: 'UNAVAILABLE',
      officialApiAvailable: false,
      profileUrl: parsedUrl.toString(),
      message: `Unable to reach Codolio public page: ${err.message}`,
      metrics: {
        totalDsaSolved: null,
        platformStats: null,
        difficultyBreakdown: null,
        contestRatings: null,
        githubStats: null,
        cScore: null,
        activity: null
      },
      lastSyncedAt: null
    });
  }
}
