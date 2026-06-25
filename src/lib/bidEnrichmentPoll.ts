let pollTimer: ReturnType<typeof setInterval> | null = null

export function stopBidEnrichmentPoll() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

/** 服务端后台解析资质要求时，定期拉取最新标讯缓存 */
export function startBidEnrichmentPoll(tick: () => void | Promise<void>) {
  stopBidEnrichmentPoll()
  pollTimer = setInterval(() => {
    void tick()
  }, 25_000)
}
