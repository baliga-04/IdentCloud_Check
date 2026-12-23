// Animated mark: the sun's rays turn slowly behind a bobbing cloud. Colours follow the sky
// palette (a pale moon at night). A tap or hover makes the rays spin and the cloud hop.
export default function Logo() {
  return <svg className="logo-mark" viewBox="0 0 40 40" aria-hidden="true">
    <g className="logo-sun">
      <g className="logo-rays">
        {[0, 45, 90, 135, 180, 225, 270, 315].map(angle =>
          <line key={angle} x1="25" y1="5.2" x2="25" y2="8.2" transform={`rotate(${angle} 25 13)`} />)}
      </g>
      <circle className="logo-disc" cx="25" cy="13" r="5" />
    </g>
    <path className="logo-cloud" d="M10 33h17.5a6.5 6.5 0 0 0 .7-12.96A9 9 0 0 0 11.3 22.6 5.3 5.3 0 0 0 10 33Z" />
  </svg>;
}
