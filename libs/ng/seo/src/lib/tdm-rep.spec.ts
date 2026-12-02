import { buildTdmRep } from './tdm-rep';

describe('buildTdmRep', () => {
  it('writes location and tdm-reservation (1 or 0), and tdm-policy when given', () => {
    expect(
      buildTdmRep([
        { location: '/directory-b/images/*.jpg', reserved: false },
        { location: '/', reserved: true, policy: 'https://example.com/policy.json' },
      ]),
    ).toEqual([
      { location: '/directory-b/images/*.jpg', 'tdm-reservation': 0 },
      { location: '/', 'tdm-reservation': 1, 'tdm-policy': 'https://example.com/policy.json' },
    ]);
  });

  it('always returns an array, even for one rule', () => {
    expect(Array.isArray(buildTdmRep([{ location: '/', reserved: true }]))).toBe(true);
  });

  it.each([
    ['no rules', []],
    ['location without slash', [{ location: 'a', reserved: true }]],
    ['location with line break', [{ location: '/a\nb', reserved: true }]],
    ['location with space', [{ location: '/a b', reserved: true }]],
    ['bad policy', [{ location: '/', reserved: true, policy: 'javascript:alert(1)' }]],
    ['policy with line break', [{ location: '/', reserved: true, policy: 'https://example.com/\nx' }]],
  ])('rejects %s', (_label, rules) => {
    expect(() => buildTdmRep(rules)).toThrow(TypeError);
  });
});
