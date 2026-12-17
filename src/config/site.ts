export const SITE = {
  name: 'VisaPulse',
  tagline: 'Reverse Trip Matcher by Passport, Budget, Weather & FX',
  description:
    'Find where you can actually fly next month: match 20 passports against 40 global destinations by real visa access, daily budget, monthly climate, and live FX purchasing power.',
  url: 'https://visa.world360hub.com',
  email: 'contact@world360hub.com',
  nav: [
    { label: 'Trip Matcher', href: '/' },
    { label: 'Passports', href: '/#passports' },
    { label: 'Destinations', href: '/#sweet-spots' },
    { label: 'About', href: '/about' },
  ],
  footerLinks: [
    { label: 'About & Methodology', href: '/about' },
    { label: 'Privacy Policy', href: '/privacy-policy' },
    { label: 'Terms of Use', href: '/terms' },
    { label: 'Contact', href: '/contact' },
  ],
} as const;
