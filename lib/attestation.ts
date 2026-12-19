import { createHash } from "node:crypto";

export type AttestationInput = {
  emailOrUserId: string;
  filenameOrUrl: string;
  consentGranted: boolean;
  attestedAt?: string;
};

export type AttestationRecord = {
  attestation_hash: string;
  attested_at: string;
  consent_granted: boolean;
};

/** SHA-256 fingerprint of submitter + asset + consent + timestamp for audit logs. */
export function buildAttestation(input: AttestationInput): AttestationRecord {
  const attested_at = input.attestedAt ?? new Date().toISOString();
  const consent_granted = Boolean(input.consentGranted);
  const payload = [
    input.emailOrUserId.trim().toLowerCase(),
    input.filenameOrUrl.trim(),
    consent_granted ? "1" : "0",
    attested_at,
  ].join("|");

  return {
    attestation_hash: createHash("sha256").update(payload, "utf8").digest("hex"),
    attested_at,
    consent_granted,
  };
}
