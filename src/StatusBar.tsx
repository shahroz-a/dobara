/** Only drawn around the phone on a computer; a real phone brings its own. */
export function StatusBar({ time }: { time: string }) {
  return (
    <div className="status" aria-hidden="true">
      <span>{time}</span>
      <i />
      <span>
        <svg width="19.2" height="12.2" viewBox="0 0 19.2 12.2"><path d="M1 7.700h1.200q.900 0 .900.900v2.700q0 .900-.900.900H1q-.900 0-.900-.900V8.600q0-.900.900-.900ZM6.300 5.500h1.200q.900 0 .900.900v4.900q0 .900-.900.900H6.300q-.900 0-.900-.900V6.400q0-.900.900-.900ZM11.600 2.900h1.200q.900 0 .900.900v7.500q0 .900-.900.900h-1.200q-.900 0-.900-.900V3.800q0-.900.900-.900ZM17 0h1.200q.900 0 .900.900v10.400q0 .900-.900.900H17q-.900 0-.900-.900V.900q0-.900.900-.900Z" fill="currentColor" /></svg>
        <svg width="27.300" height="13" viewBox="0 0 27.300 13"><rect x=".5" y=".5" width="24" height="12" rx="3.800" fill="none" stroke="currentColor" strokeOpacity=".35" /><rect x="2" y="2" width="21" height="9" rx="2.500" fill="currentColor" /><path d="M26 4.600v3.800a2.060 2.060 0 0 0 0-3.800Z" fill="currentColor" fillOpacity=".4" /></svg>
      </span>
    </div>
  )
}
