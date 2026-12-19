/**
 * Official Codeforces Public REST API Proxy (/api/codeforces)
 * Fetches user.info and user.rating for handle `Yogesh_Pandey`
 */

export default async function handler(req, res) {
  const handle = (req.query?.handle || 'Yogesh_Pandey').trim();

  try {
    const [infoRes, ratingRes] = await Promise.all([
      fetch(`https://codeforces.com/api/user.info?handles=${encodeURIComponent(handle)}`, {
        signal: AbortSignal.timeout(5000)
      }),
      fetch(`https://codeforces.com/api/user.rating?handle=${encodeURIComponent(handle)}`, {
        signal: AbortSignal.timeout(5000)
      })
    ]);

    const infoJson = infoRes.ok ? await infoRes.json() : null;
    const ratingJson = ratingRes.ok ? await ratingRes.json() : null;

    if (!infoJson || infoJson.status !== 'OK' || !Array.isArray(infoJson.result) || !infoJson.result[0]) {
      return res.status(200).json({
        platform: 'Codeforces',
        handle,
        status: 'UNAVAILABLE',
        source: 'codeforces-api',
        message: infoJson?.comment || 'Codeforces API unavailable or handle not found.',
        fetchedAt: null
      });
    }

    const u = infoJson.result[0];
    const contests = ratingJson?.status === 'OK' && Array.isArray(ratingJson.result) ? ratingJson.result : [];

    return res.status(200).json({
      platform: 'Codeforces',
      handle: u.handle,
      profileUrl: `https://codeforces.com/profile/${encodeURIComponent(u.handle)}`,
      status: 'LIVE',
      source: 'codeforces-api',
      fetchedAt: new Date().toISOString(),
      rating: typeof u.rating === 'number' ? u.rating : null,
      maxRating: typeof u.maxRating === 'number' ? u.maxRating : null,
      rank: u.rank || 'Unrated',
      maxRank: u.maxRank || null,
      contestsCount: contests.length,
      recentContests: contests.slice(-5).reverse().map(c => ({
        contestName: c.contestName,
        rank: c.rank,
        newRating: c.newRating,
        oldRating: c.oldRating
      }))
    });
  } catch (err) {
    return res.status(200).json({
      platform: 'Codeforces',
      handle,
      status: 'UNAVAILABLE',
      source: 'codeforces-api',
      message: err.message || 'Unable to reach Codeforces API',
      fetchedAt: null
    });
  }
}
