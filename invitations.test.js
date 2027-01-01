import test from "node:test";
import assert from "node:assert/strict";
import { invitations, shareLinks } from "./public/invitations.js";

const lan = "http://pi2helpthisman.local:3000/";
const dns = "http://meine-woerter.home.arpa/";
const ip = "http://10.77.0.1:18081/";
const game = { lan, dns, ip };
const room = { code: "ABCDE", token: "secret" };

function links(current, data, state = room) {
  const options = invitations(state, current, shareLinks(data));
  return Object.fromEntries(options.map(({ id, link }) => [id, link]));
}

test("QR and copy use only the room code on each selected origin", () => {
  for (const origin of [lan, dns, ip, "https://words.example:4430/"]) {
    const page = origin + "?token=secret#admin";
    assert.deepEqual(links(page, game), {
      auto: origin + "?room=ABCDE",
      lan: lan + "?room=ABCDE",
      dns: dns + "?room=ABCDE",
      ip: ip + "?room=ABCDE",
    });
  }
});

test("a confirmed shared name gives LAN, proxy and VPN guests the same room URL on port 80", () => {
  const shared = { ...game, shared: dns };
  for (const origin of [
    lan, dns, ip, "http://localhost:3000/", "http://192.168.2.10:3000/",
    "http://words.local:8080/", "http://guest:secret@words.local/",
  ]) {
    const options = links(origin + "?session=secret#admin", shared);
    assert.equal(options.auto, dns + "?room=ABCDE");
    assert.equal(options.shared, options.auto);
    assert.equal(options.lan, lan + "?room=ABCDE");
    assert.equal(options.dns, dns + "?room=ABCDE");
    assert.equal(options.ip, ip + "?room=ABCDE");
    for (const link of Object.values(options)) {
      assert.equal(new URL(link).search, "?room=ABCDE");
      assert.doesNotMatch(link, /secret|#|admin/);
    }
  }
  const direct = "http://192.168.2.10:3000/";
  assert.equal(links(direct, shared).current, direct + "?room=ABCDE");
  assert.equal(invitations(room, direct, shared).find(x => x.id === "shared").label, "LAN + VPN");
});

test("HTTPS requires the matching shared name and preserves the browser protocol", () => {
  const https = "https://meine-woerter.home.arpa/";
  const options = { ...game, shared: dns, https };
  const secure = links("https://words.example.org/?guest=secret#admin", options);
  assert.equal(secure.auto, https + "?room=ABCDE");
  assert.equal(secure.https, secure.auto);
  assert.equal(secure.shared, dns + "?room=ABCDE");
  const home = links(lan, options);
  assert.equal(home.auto, home.shared);
  assert.equal(home.https, secure.https);
  assert.equal(links(lan, { https }).https, undefined);
  for (const bad of [dns, "https://other.home.arpa/", https + "?token=secret",
    "https://guest:pass@meine-woerter.home.arpa/", "https://meine-woerter.home.arpa:8443/"]) {
    assert.equal(links(lan, { ...options, https: bad }).https, undefined);
  }
});

test("a paused VPN retains the shared name without inventing tunnel routes", () => {
  for (const current of [dns, lan]) {
    assert.deepEqual(links(current, { shared: dns, lan }), {
      auto: dns + "?room=ABCDE",
      shared: dns + "?room=ABCDE",
      lan: lan + "?room=ABCDE",
    });
  }
  const secure = "https://words.example.org/";
  const options = links(secure, { shared: dns, ...game });
  assert.equal(options.auto, secure + "?room=ABCDE");
  assert.equal(options.shared, dns + "?room=ABCDE");
});

test("a VPN-only name, conflicting host or custom proxy port cannot enable shared mode", () => {
  for (const shared of [
    "http://other.home.arpa/", "http://words.home.arpa:8080/",
    "http://words.home.arpa:80/", "http://words.home.arpa/?room=ABCDE",
    "https://words.home.arpa/", "http://192.168.2.10/", undefined, null,
  ]) {
    const options = links(lan, { ...game, shared });
    assert.equal(options.shared, undefined);
    assert.equal(options.auto, lan + "?room=ABCDE");
  }
});

test("standalone play and current VPN origins work without the hub", () => {
  assert.deepEqual(links(lan), { auto: lan + "?room=ABCDE" });
  assert.deepEqual(links(dns), {
    auto: dns + "?room=ABCDE",
    dns: dns + "?room=ABCDE",
    ip: ip + "?room=ABCDE",
  });
  assert.deepEqual(links(ip), {
    auto: ip + "?room=ABCDE",
    ip: ip + "?room=ABCDE",
  });
  assert.equal(links(lan, { lan, ip }).dns, undefined);
});

test("local browser keeps its LAN choices and skips the raw tunnel adapter", () => {
  const local = "http://localhost:3001";
  const state = {
    ...room,
    addresses: ["10.77.0.1", "192.168.3.2", "10.0.0.4"],
  };
  assert.deepEqual(links(local, null, state), {
    auto: "http://192.168.3.2:3001/?room=ABCDE",
    "192.168.3.2": "http://192.168.3.2:3001/?room=ABCDE",
    "10.0.0.4": "http://10.0.0.4:3001/?room=ABCDE",
  });
  assert.equal(links(local, game, state).auto, lan + "?room=ABCDE");
  assert.equal(links(ip, game, state).auto, ip + "?room=ABCDE");
  assert.deepEqual(links(lan, game, state), links(lan, game));
});

test("reject secrets, invalid VPN names, other ports and malformed origins", () => {
  for (const url of [
    "http://guest:secret@words.home.arpa/",
    "http://words.home.arpa:65536/",
    "http://localhost:3000/",
    "http://127.0.0.1:3000/",
    "http://words.home.arpa/control/",
    dns + "?token=admin",
    dns + "#secret",
    "javascript:alert(1)",
    [dns],
    null,
  ]) {
    assert.deepEqual(shareLinks({ lan: url, dns: url, ip: url, shared: url }), shareLinks());
  }
  for (const url of [
    "http://words.home.arpa.example/",
    "http://words.other.home.arpa/",
    "http://-words.home.arpa/",
    "http://words-.home.arpa/",
    "http://10.77.0.1:8088/",
    "http://10.77.0.1:18080/",
  ]) {
    assert.deepEqual(shareLinks({ dns: url, ip: url, shared: url }), shareLinks());
  }
});
