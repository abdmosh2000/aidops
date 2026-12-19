// AidOps logo, drawn inline so it can switch colours for dark backgrounds.
// Shapes are taken unchanged from public/aidops-logo.svg.
//   tone="dark"  — pine mark and wordmark, for light backgrounds (original)
//   tone="light" — white mark and wordmark, for the pine nav and sidebars
//   mark         — the "A" mark only, without the wordmark

const COLORS = {
  dark: { ink: '#102F2B', check: '#00A47D' },
  light: { ink: '#FFFFFF', check: '#27D49D' },
}

function Mark({ ink, check }) {
  return (
    <g transform="translate(1 1) scale(1.26)">
      <path fill={ink} d="M15.58 62 41 0H79L93.35 35 70.25 50 60 25 44.83 62ZM74 70.732 86 100H120L97.45 45Z" />
      <path fill={check} d="M0 100 15.58 62 46 80 93.35 35 99.91 51 52 100Z" />
    </g>
  )
}

export default function Logo({ tone = 'dark', mark = false, className = 'h-8 w-auto', title = 'AidOps' }) {
  const c = COLORS[tone]
  if (mark) {
    return (
      <svg viewBox="0 0 154 128" className={className} role="img" aria-label={title}>
        <title>{title}</title>
        <Mark {...c} />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 680 144" className={className} role="img" aria-label={title} dir="ltr">
      <title>{title}</title>
      <Mark {...c} />
      <g transform="translate(181 16)" fill={c.ink} fillRule="evenodd">
        <path d="M0 100 37 0H65L102 100H77.3L70.9 80.8H31.1L24.7 100ZM37.4 61.5H64.6L51 21.3Z" />
        <path transform="translate(109 0)" d="M0 25H22.6V100H0ZM11.3 14C3.9 14 -1.4 8.8 -1.4 1.9S3.9 -10.1 11.3 -10.1 24 -5 24 1.9 18.7 14 11.3 14Z" />
        <path transform="translate(140 0)" d="M56.5 -5H79V100H57.2V90.8C52.2 97.8 44.2 101.8 34.2 101.8 14.8 101.8 0 86.3 0 62.5S14.8 23.2 34.2 23.2C44.1 23.2 51.7 27.2 56.5 33.6ZM40 42.6C29.7 42.6 22.7 50.6 22.7 62.5S29.7 82.4 40 82.4C50.1 82.4 57.1 74.4 57.1 62.5S50.1 42.6 40 42.6Z" />
        <path transform="translate(229 0)" d="M53.1 -2C83.5 -2 106.2 20.1 106.2 50S83.5 102 53.1 102 0 79.9 0 50 22.7 -2 53.1 -2ZM53.1 19.4C35.9 19.4 24.2 32.3 24.2 50S35.9 80.6 53.1 80.6 82 67.7 82 50 70.3 19.4 53.1 19.4Z" />
        <path transform="translate(345 0)" d="M0 25H21.8V34.3C26.8 27.2 34.8 23.2 44.8 23.2 64.2 23.2 79 38.7 79 62.5S64.2 101.8 44.8 101.8C34.9 101.8 27.3 97.8 22.5 91.4V127H0ZM39 42.6C28.9 42.6 21.9 50.6 21.9 62.5S28.9 82.4 39 82.4C49.3 82.4 56.3 74.4 56.3 62.5S49.3 42.6 39 42.6Z" />
        <path transform="translate(427 0)" d="M.3 89.7 11 74.8C18.7 80.9 28.9 84.7 38 84.7 45.4 84.7 49.6 82.6 49.6 78.7 49.6 74.6 44 73.1 32.8 70.8 17.5 67.7 4.2 63.4 4.2 47.3 4.2 32.6 16.9 23.2 36.1 23.2 48.8 23.2 60.4 26.6 69.1 33L59.3 47.7C52.3 42.9 43.8 40.1 35.5 40.1 29.3 40.1 25.3 42.1 25.3 45.7 25.3 49.7 31.5 51.3 42.1 53.4 58.3 56.6 70.8 61.4 70.8 77.2 70.8 92.5 57.7 101.8 37.5 101.8 22.4 101.8 9.9 97.6 .3 89.7Z" />
      </g>
    </svg>
  )
}
