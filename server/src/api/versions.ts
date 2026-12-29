import {gameVersion, newerVersion, protocolVersion, validVersion} from "../../../lib/version";

export const releasePolicy = {
  latest: gameVersion,
  minimum: "1.0.0",
  protocol: protocolVersion,
  minimumProtocol: 1,
  stores: {android: null, ios: null}
};

export const trackedVersions = new Set([gameVersion, "1.0.0"]);

export function compatible(_protocol: unknown, _version: unknown) {
  const protocol = _protocol === undefined ? 1 : _protocol;
  const version = _version === undefined ? "1.0.0" : _version;
  return typeof protocol === "number" && Number.isSafeInteger(protocol)
    && protocol >= releasePolicy.minimumProtocol && protocol <= releasePolicy.protocol
    && validVersion(version) && !newerVersion(releasePolicy.minimum, version);
}
