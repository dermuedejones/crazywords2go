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
    assert.deepEqual(shareLinks({ lan: url, dns: url, ip: url }), shareLinks());
  }
  for (const url of [
    "http://words.home.arpa.example/",
    "http://words.other.home.arpa/",
    "http://-words.home.arpa/",
    "http://words-.home.arpa/",
    "http://10.77.0.1:8088/",
    "http://10.77.0.1:18080/",
  ]) {
    assert.deepEqual(shareLinks({ dns: url, ip: url }), shareLinks());
  }
});
