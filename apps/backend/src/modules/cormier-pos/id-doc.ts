// Identity document numbers at rest (SECURITY.md).
// The column stays a string: values written before sealing are still readable
// and are sealed again on the next POS load. The ciphertext is bound to the
// customer, so copying it onto another profile does not decrypt.
import {
  isSealed,
  openStored,
  sealStored,
} from '../../integration-hub/secret-box';

export const idDocContext = (customerId: string) =>
  `cormier-id-doc:${customerId}`;

export function readIdDoc(
  customerId: string,
  stored: string | null | undefined,
): string | null {
  if (!stored) return null;
  return openStored(stored, idDocContext(customerId));
}

export function writeIdDoc(customerId: string, plain: string): string {
  return sealStored(plain, idDocContext(customerId));
}

export function idDocNeedsSeal(stored: string | null | undefined): boolean {
  return !!stored && !isSealed(stored);
}

export function maskIdDoc(plain: string): string {
  return '••••' + plain.slice(-4);
}
