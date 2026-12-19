/**
 * Serverless LeetCode GraphQL Proxy (/api/leetcode)
 */

export default async function handler(req, res) {
  const username = req.query.username || 'Yogesh_090';

  const query = JSON.stringify({
    query: `query getUserProfile($username: String!) {
      matchedUser(username: $username) {
        username
        languageProblemCount {
          languageName
          problemsSolved
        }
        submitStatsGlobal {
          acSubmissionNum {
            difficulty
            count
            submissions
          }
          totalSubmissionNum {
            difficulty
            count
            submissions
          }
        }
        profile {
          ranking
          reputation
          starRating
        }
      }
      recentAcSubmissionList(username: $username, limit: 10) {
        id
        title
        titleSlug
        timestamp
      }
    }`,
    variables: { username }
  });

  try {
    const response = await fetch('https://leetcode.com/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0'
      },
      body: query,
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: `LeetCode upstream HTTP ${response.status}` });
    }

    const data = await response.json();
    return res.status(200).json(data);
  } catch (error) {
    const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return res.status(isTimeout ? 504 : 500).json({ error: error.message });
  }
}
