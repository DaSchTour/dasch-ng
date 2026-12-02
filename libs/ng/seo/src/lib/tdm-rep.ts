import { httpUrl } from './validate';

/** Where the rules are served, as `application/json`. */
export const TDM_REP_PATH = '/.well-known/tdmrep.json';

export interface TdmRepRule {
  /**
   * Path pattern the rule applies to, starting with `/`. `*` matches any characters, a trailing `$` ends the match.
   * The first matching rule wins, so list specific rules first.
   */
  location: string;
  /** `true` reserves the text and data mining rights for this location, `false` says they are not reserved. */
  reserved: boolean;
  /** Absolute http(s) URL of a policy that says under which terms mining is allowed. */
  policy?: string;
}

/**
 * Builds `/.well-known/tdmrep.json` for the W3C
 * [TDM Reservation Protocol](https://www.w3.org/community/reports/tdmrep/CG-FINAL-tdmrep-20240510/)
 * (a community group final report, not a W3C standard): a machine-readable way to reserve the rights for text and
 * data mining of your content, which is what EU copyright law (Article 4 of Directive 2019/790) asks for.
 *
 * @example
 * buildTdmRep([
 *   { location: '/press/*', reserved: false },
 *   { location: '/', reserved: true, policy: 'https://example.com/tdm-policy.json' },
 * ]);
 *
 * @throws TypeError for no rules, a location that does not start with `/`, or one with control characters or
 *   whitespace, or an invalid policy URL.
 */
export function buildTdmRep(rules: readonly TdmRepRule[]): Record<string, string | number>[] {
  if (rules.length === 0) throw new TypeError('A TDMRep file needs at least one rule');
  return rules.map((rule) => {
    // eslint-disable-next-line no-control-regex
    if (typeof rule.location !== 'string' || !rule.location.startsWith('/') || /[\s\u0000-\u001F\u007F]/.test(rule.location)) {
      throw new TypeError(`location must start with "/" and have no whitespace, got ${JSON.stringify(rule.location)}`);
    }
    const out: Record<string, string | number> = { location: rule.location, 'tdm-reservation': rule.reserved ? 1 : 0 };
    if (rule.policy !== undefined) out['tdm-policy'] = httpUrl(rule.policy, 'policy');
    return out;
  });
}
