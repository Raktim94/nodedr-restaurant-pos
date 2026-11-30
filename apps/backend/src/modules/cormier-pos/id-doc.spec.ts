import { maskIdDoc, readIdDoc, writeIdDoc } from './id-doc';

describe('id-doc', () => {
  const OLD = { ...process.env };
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-jwt-secret-with-enough-length';
    delete process.env.INTEGRATION_SECRET_KEY;
  });
  afterEach(() => {
    process.env = { ...OLD };
  });

  it('stores a sealed value and returns the original number for that customer only', () => {
    const stored = writeIdDoc('cust-1', 'RD1209384821');
    expect(stored.startsWith('v1.')).toBe(true);
    expect(stored).not.toContain('RD1209384821');
    expect(readIdDoc('cust-1', stored)).toBe('RD1209384821');
    expect(readIdDoc('cust-2', stored)).toBe(stored);
  });

  it('still reads a number saved before sealing', () => {
    expect(readIdDoc('cust-1', 'PC-77105502')).toBe('PC-77105502');
  });

  it('masks every character except the last four', () => {
    expect(maskIdDoc('RD1209384821')).toBe('••••4821');
  });
});
