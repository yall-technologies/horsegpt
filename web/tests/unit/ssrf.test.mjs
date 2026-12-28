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

test("a private address written as IPv6 is still private, however it is written", () => {
  for (const ip of ["::ffff:7f00:1", "[::ffff:7f00:1]", "::ffff:a00:5", "::ffff:a9fe:a9fe", "::FFFF:A9FE:A9FE", "0:0:0:0:0:ffff:7f00:1",
    "0000:0000:0000:0000:0000:ffff:127.0.0.1", "::ffff:0:7f00:1", "::7f00:1", "::127.0.0.1", "64:ff9b::7f00:1", "64:ff9b:1::a00:5",
    "2002:7f00:1::", "2002:a00:5::1", "2001:0:4136:e378:8000:63bf:3fff:fdd2", "2001::1"]) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
});

test("ranges set aside for tests, old tunnels and one local network are blocked", () => {
  for (const ip of ["198.51.100.7", "203.0.113.9", "192.88.99.1", "198.18.0.1", "198.19.255.255", "255.255.255.255", "fec0::1", "fc00::1",
    "febf::1", "ff02::1", "2001:db8::1", "3fff::1", "100::1", "fe80::1%eth0", "0:0:0:0:0:0:0:1"]) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
});

test("public addresses next to a blocked range still pass", () => {
  for (const ip of ["198.51.101.1", "203.0.114.1", "192.88.98.1", "192.0.1.1", "198.20.0.1", "223.255.255.255", "169.253.1.1", "::ffff:808:808",
    "2001:4860:4860::8888", "2a00:1450:4001:81b::200e", "[2606:4700:4700::1111]", "2001:200::1"]) {
    assert.equal(isBlockedAddress(ip), false, ip);
  }
});
