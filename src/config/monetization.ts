export type AffiliateProvider = 'esim' | 'stays' | 'insurance' | 'flights';

export interface MonetizationConfig {
  adsense: {
    enabled: boolean;
    publisherId: string;
    slots: {
      topBanner: string;
      inFeed: string;
      sidebar: string;
    };
  };
  affiliates: {
    enabled: boolean;
    disclosureText: string;
    providers: Record<
      AffiliateProvider,
      {
        name: string;
        label: string;
        enabled: boolean;
        baseUrl: string;
        affiliateParam: string;
        affiliateId: string;
      }
    >;
  };
}

/**
 * Clean monetization configuration.
 * AdSense and affiliate tracking IDs are disabled by default.
 * Flip `enabled: true` and insert verified publisher/partner IDs when ready.
 */
export const MONETIZATION: MonetizationConfig = {
  adsense: {
    enabled: false,
    publisherId: '',
    slots: {
      topBanner: '',
      inFeed: '',
      sidebar: '',
    },
  },
  affiliates: {
    enabled: false,
    disclosureText:
      'Some outbound trip-planning links may become partner links in the future at no extra cost to you.',
    providers: {
      esim: {
        name: 'Airalo',
        label: 'eSIM Data',
        enabled: false,
        baseUrl: 'https://www.airalo.com/',
        affiliateParam: 'irclickid',
        affiliateId: '',
      },
      stays: {
        name: 'Booking.com',
        label: 'Stays',
        enabled: false,
        baseUrl: 'https://www.booking.com/searchresults.html',
        affiliateParam: 'aid',
        affiliateId: '',
      },
      insurance: {
        name: 'SafetyWing',
        label: 'Travel Insurance',
        enabled: false,
        baseUrl: 'https://safetywing.com/nomad-insurance',
        affiliateParam: 'referenceID',
        affiliateId: '',
      },
      flights: {
        name: 'Skyscanner',
        label: 'Flights',
        enabled: false,
        baseUrl: 'https://www.skyscanner.net/',
        affiliateParam: 'associateid',
        affiliateId: '',
      },
    },
  },
};

export interface PartnerLink {
  provider: AffiliateProvider;
  label: string;
  partnerName: string;
  href: string;
  isAffiliate: boolean;
  isExternal: boolean;
}

export function buildPartnerLinks(city: string, country: string, slug: string): PartnerLink[] {
  const query = encodeURIComponent(`${city}, ${country}`);
  const countrySlug = country
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const providers: AffiliateProvider[] = ['esim', 'stays', 'insurance', 'flights'];

  return providers.map((provider) => {
    const cfg = MONETIZATION.affiliates.providers[provider];
    const affiliateActive =
      MONETIZATION.affiliates.enabled && cfg.enabled && cfg.affiliateId.trim().length > 0;

    if (!affiliateActive) {
      return {
        provider,
        label: cfg.label,
        partnerName: cfg.name,
        href: `/destination/${slug}#trip-essentials`,
        isAffiliate: false,
        isExternal: false,
      };
    }

    let url = cfg.baseUrl;
    if (provider === 'esim') {
      url = `https://www.airalo.com/${countrySlug}-esim?${cfg.affiliateParam}=${encodeURIComponent(cfg.affiliateId)}`;
    } else if (provider === 'stays') {
      url = `${cfg.baseUrl}?ss=${query}&${cfg.affiliateParam}=${encodeURIComponent(cfg.affiliateId)}`;
    } else if (provider === 'insurance') {
      url = `${cfg.baseUrl}?${cfg.affiliateParam}=${encodeURIComponent(cfg.affiliateId)}`;
    } else {
      url = `${cfg.baseUrl}?${cfg.affiliateParam}=${encodeURIComponent(cfg.affiliateId)}`;
    }

    return {
      provider,
      label: cfg.label,
      partnerName: cfg.name,
      href: url,
      isAffiliate: true,
      isExternal: true,
    };
  });
}
