// Who may open a session on the box's bus, by the Origin header.
// Browsers always send it and a page can't change it; programs send none.
// Usage: node origins.js <router host>
const WebSocket = require("ws");

const url = `ws://${process.argv[2]}:8080/ws`;

const allowed = [
  undefined, // programs: DAPPMANAGER, monitors, Python and Node services, and the Admin's /ws since Admin 10.0.83
  // the Admin, under every name the box's DNS gives it
  "http://my.ava.do",
  "http://admin.my.ava.do",
  "http://my.dappnode",
  "http://admin.dappnode",
  "http://my.avado",
  "http://my.admin.dnp.dappnode.eth",
  "http://172.33.1.9",
  // over https through the Admin's /ws, which passed the Origin on up to Admin 10.0.82
  "https://my.ava.do",
  "https://admin.my.ava.do",
  "https://my.dappnode",
  "https://admin.dappnode",
  "https://my.avado",
  "https://my.admin.dnp.dappnode.eth",
  "https://172.33.1.9",
  // the setup page for a new AVADO
  "http://go.ava.do",
  // the package pages that open a session
  "http://teku.my.ava.do",
  "http://teku-gnosis.my.ava.do",
  "http://teku-holesky.my.ava.do",
  "http://teku-prater.my.ava.do",
  "http://nimbus.my.ava.do",
  "http://nimbus-holesky.my.ava.do",
  "http://nimbus-prater.my.ava.do",
  "http://prysm-beacon-chain-mainnet.my.ava.do",
  "http://prysm-beacon-chain-prater.my.ava.do",
  "http://lighthouse.my.ava.do",
  "http://lighthouse-gnosis.my.ava.do",
  "http://lighthouse-holesky.my.ava.do",
  "http://lighthouse-prater.my.ava.do",
  "http://rocketpool.my.ava.do",
  "http://qtum.my.ava.do",
  "http://eth2keygen.my.ava.do",
  "http://my.eth2keygen.avado.dnp.dappnode.eth",
  "http://eth2keygengnosis.my.ava.do",
  "http://avalanchego.my.ava.do",
  "http://my.avalanchego.avado.dnp.dappnode.eth",
  "http://bee.my.ava.do",
  "http://divi.my.ava.do",
  "http://solana.my.ava.do",
  "http://ryo-client.my.ava.do:81",
  "http://my.ryo-client.avado.dnp.dappnode.eth:81",
  "http://my.acloud-client.avado.dnp.dappnode.eth:81",
  "http://avado-tornadocashrelayerv2.my.ava.do",
  "http://my.avado-tornadocashrelayer.public.dappnode.eth:82"
];

const refused = [
  // The IPFS package shows any web page that is on IPFS, under all its names
  "http://ipfs.my.ava.do:8080",
  "http://ipfs.my.ava.do",
  "http://ipfs.my.ava.do:5001",
  "http://ipfs.dappnode:8080",
  "http://ipfs.avado:8080",
  "http://ipfs.avadopackage.com:8080",
  "http://my.ipfs.dnp.dappnode.eth:8080",
  "http://172.33.1.5:8080",
  // avadopackage.com is not registered: anybody could buy it
  "http://teku.avadopackage.com",
  "http://my.avadopackage.com",
  "http://qtum.avadopackage.com",
  "http://divi.avadopackage.com",
  "https://anything.avadopackage.com",
  // Other packages and other ports: they show files, mails and pages of others
  "https://avalanchego.my.ava.do", // passes wallet.avax.network on
  "http://bee.my.ava.do:1633", // any web page on Swarm
  "https://qtum.my.ava.do:8443",
  "https://paperless.my.ava.do",
  "https://jellyfin.my.ava.do",
  "http://mempool.my.ava.do",
  "http://eth2validator.my.ava.do:81",
  "http://remoteconnect.my.ava.do",
  "http://ethdo.my.ava.do", // these pages ask their own backend
  "http://obol.my.ava.do",
  "http://stader.my.ava.do",
  "http://aquapatina-node.my.ava.do",
  "http://my.polkadotcustom.avado.dnp.dappnode.eth:81",
  "http://new-package.my.ava.do",
  "http://teku.my.ava.do:8080",
  "http://my.ava.do:8080",
  "http://go.ava.do:8080",
  "http://172.33.0.15",
  "http://172.33.1.20",
  // other sites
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
  "http://attacker-teku.my.ava.do",
  "http://attacker.teku.my.ava.do",
  "http://notmy.ava.do",
  "http://my-ava.do",
  "http://myxava.do",
  "http://ava.do",
  "https://www.ava.do",
  "http://my.avado.attacker.example",
  "http://evilavado",
  "http://attacker.dappnode.eth",
  "http://my.admin.dnp.dappnode.eth.attacker.example",
  "http://172.33.1.9.attacker.example",
  "http://172a33.1.9",
  "http://1172.33.1.9",
  "http://go.ava.do.attacker.example"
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
