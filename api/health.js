/**
 * Backend Health & Configuration Readiness Endpoint (/api/health)
 * Never exposes secret values; reports boolean readiness only.
 */

export default async function handler(req, res) {
  const hasGemini = !!process.env.GEMINI_API_KEY;
  const hasOpenAI = !!process.env.OPENAI_API_KEY;
  const hasAnthropic = !!process.env.ANTHROPIC_API_KEY;
  const hasKV = !!(
    (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL) &&
    (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN)
  );

  return res.status(200).json({
    ok: true,
    timestamp: new Date().toISOString(),
    capabilities: {
      aiConfigured: hasGemini || hasOpenAI || hasAnthropic,
      aiProviders: { gemini: hasGemini, openai: hasOpenAI, anthropic: hasAnthropic },
      adminAuthConfigured: !!(process.env.ADMIN_SECRET || process.env.DEVLOG_ADMIN_TOKEN),
      persistentKVConfigured: hasKV,
      cronSecretConfigured: !!process.env.CRON_SECRET,
      githubTokenConfigured: !!process.env.GITHUB_TOKEN,
      emailConfigured: !!(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL)
    }
  });
}
