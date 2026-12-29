import { test } from "node:test";
import assert from "node:assert/strict";
import { isBlockedAddress } from "../../src/core/net/blocked-ip.ts";

test("private, loopback, metadata and reserved addresses are blocked", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254",
    "0.0.0.0", "100.64.0.1", "224.0.0.1", "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1",
    "[::1]", "not-an-ip", "192.0.2.5"]) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
});

test("public addresses pass", () => {
  for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "172.15.0.1", "100.128.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
    assert.equal(isBlockedAddress(ip), false, ip);
  }
});

test("an inside IPv4 address hidden in an IPv6 one is blocked, in hex or dotted, long or short", () => {
  for (const ip of ["::ffff:a9fe:a9fe", "[::ffff:a00:1]", "::ffff:7f00:1", "0:0:0:0:0:ffff:c0a8:101", "::FFFF:AC10:1", "::a00:1", "::7f00:1", "::10.0.0.1",
    "2002:a00:1::", "2002:7f00:1::1", "2002:a9fe:a9fe:0:0:0:0:1", "0:0:0:0:0:0:0:1", "0:0:0:0:0:0:0:0", "64:ff9b::a00:1", "2001:db8::1", "2001:0:a00:1::", "fe80::1%eth0", "ff02::1", "fc00::1", "febf::1"]) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
  for (const ip of ["::ffff:808:808", "2002:808:808::1", "2606:4700:4700:0:0:0:0:1111", "2001:4860:4860::8888", "2a00:1450:4001::"]) assert.equal(isBlockedAddress(ip), false, ip);
});
