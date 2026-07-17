export function isEligibleForGeocoding(record, options = {}) {
  if (!record?.id) {
    return false;
  }

  if (!Array.isArray(record.addressCandidates) || record.addressCandidates.length === 0) {
    return false;
  }

  if (hasAcceptedVerifiedLocation(record) && !options.forceAccepted) {
    return false;
  }

  if (record.location?.status === "REJECTED" && !options.forceRejected) {
    return false;
  }

  if (record.business?.status === "NOT_FOUND" && !options.includeNotFound) {
    return false;
  }

  if (record.business?.status !== "VERIFIED" && !options.includeAmbiguous) {
    return false;
  }

  return true;
}

export function hasAcceptedVerifiedLocation(record) {
  return (
    Number.isFinite(record.location?.latitude) &&
    Number.isFinite(record.location?.longitude) &&
    record.location?.status === "VERIFIED" &&
    record.location?.manuallyVerified === true
  );
}
