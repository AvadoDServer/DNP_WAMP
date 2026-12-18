// Who may open a session on the box's bus, by the Origin header.
// Browsers always send it and a page can't change it; programs send none.
// Usage: node origins.js <router host>
const WebSocket = require("ws");

const url = `ws://${process.argv[2]}:8080/ws`;

const allowed = [
  undefined, // programs: DAPPMANAGER, monitors, Python and Node services
  // the Admin
  "http://my.ava.do",
  "https://admin.my.ava.do", // through the Admin's own /ws
  "http://admin.my.ava.do",
  "http://my.avado",
  "http://my.dappnode",
  "http://admin.dappnode",
  "http://my.avadopackage.com",
  "http://my.admin.dnp.dappnode.eth",
  "http://172.33.1.9",
  // package pages, under every name the box's DNS gives them
  "http://teku.my.ava.do",
  "https://teku.my.ava.do",
  "http://eth2validator.my.ava.do:81",
  "https://qtum.my.ava.do:8443",
  "http://remoteconnect.my.ava.do",
  "http://avado-dnp-nethermind.my.ava.do:8545",
  "http://teku.avadopackage.com",
  "http://eth2validator.avadopackage.com:81",
  "http://teku.avado.dappnode",
  "http://remoteconnect.avado",
  "http://teku.avado.avado",
  "http://my.teku.avado.dnp.dappnode.eth",
  "http://my.ssv.avado.dappnode.eth",
  "http://my.ethchain-geth.public.dappnode.eth:8545",
  "http://172.33.0.15",
  "http://172.33.0.15:8080",
  "http://172.33.1.20",
  // the setup page for a new AVADO
  "http://go.ava.do"
];

const refused = [
  "https://attacker.example",
  "http://attacker.example",
  "http://attacker.example:8080",
  "null", // sandboxed frames, data: and file: pages
  "file://",
  "http://localhost:3000",
  "http://192.168.1.10",
  "chrome-extension://abcdefghijklmnop",
  // names that only look like ours
  "http://my.ava.do.attacker.example",
  "http://teku.my.ava.do.attacker.example",
  "http://notmy.ava.do",
  "http://my-ava.do",
  "http://myxava.do",
  "http://ava.do",
  "https://www.ava.do",
  "http://my.avado.attacker.example",
  "http://evilavado",
  "http://evildappnode",
  "http://evilavadopackage.com",
  "http://avadopackage.com.attacker.example",
  "http://my.attacker.eth",
  "http://attacker.dappnode.eth",
  "http://my.admin.dnp.dappnode.eth.attacker.example",
  "http://172.33.attacker.example",
  "http://172.33.1.attacker.example",
  "http://172.33.1.9.attacker.example",
  "http://172.33.4.1",
  "http://172.33.200.1",
  "http://172.133.1.9",
  "http://172a33.1.9",
  "http://1172.33.1.9",
  "http://go.ava.do.attacker.example",
  "http://go.ava.do:8080"
];

// "session" when the router welcomes the client, else why not
function attempt(origin) {
  return new Promise(resolve => {
    const ws = new WebSocket(url, ["wamp.2.json"], origin === undefined ? {} : { origin });
    const done = result => {
      clearTimeout(timer);
      resolve(result);
      ws.terminate();
    };
    const timer = setTimeout(() => done("timeout"), 20000);
    ws.on("unexpected-response", (_, res) => done(`refused ${res.statusCode}`));
    ws.on("error", e => done(`error ${e.message}`));
    ws.on("open", () =>
      ws.send(JSON.stringify([1, "dappnode_admin", { roles: { caller: {} } }]))
    );
    ws.on("message", data => {
      const [type, , details] = JSON.parse(data);
      done(type === 2 && details.authrole === "core_package" ? "session" : `answer ${data}`);
    });
  });
}

(async () => {
  let failed = 0;
  const check = async (origin, expected) => {
    const got = await attempt(origin);
    const ok = got === expected;
    if (!ok) failed++;
    console.log(`${ok ? "ok  " : "FAIL"} ${origin || "(no Origin)"}: ${got}`);
  };
  for (const origin of allowed) await check(origin, "session");
  for (const origin of refused) await check(origin, "refused 400");
  console.log(`${allowed.length + refused.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
