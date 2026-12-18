// The kinds of programs that use the bus from inside the box: the autobahn
// versions in the DAPPMANAGER, the Admin and the package monitors, and Node's
// own WebSocket (Care, AI Connect, Rocket Pool). Each must be able to call,
// register, subscribe and publish, and the long-lived ones must come back by
// themselves after the router restarts.
// Usage: node programs.js <router host> [restart]
//   restart: waits for the router to go away and come back, then checks again
const url = `ws://${process.argv[2]}:8080/ws`;
const realm = "dappnode_admin";
const withRestart = process.argv[3] === "restart";
const run = require("os").hostname(); // several runs can share a router

const sleep = ms => new Promise(r => setTimeout(r, ms));
const within = (promise, ms, what) =>
  Promise.race([
    promise,
    sleep(ms).then(() => {
      throw Error(`${what}: nothing after ${ms / 1000} s`);
    })
  ]);

function connect(name) {
  const autobahn = require(name);
  const state = { name, opened: 0, session: null };
  const connection = new autobahn.Connection({ url, realm });
  connection.onopen = session => {
    state.opened++;
    state.session = session;
    session.register(`echo.${name}.${run}`, (args, kwargs) => JSON.stringify({ name, kwargs }));
  };
  connection.onclose = reason => {
    state.session = null;
    console.log(`     ${name}: ${reason}`);
  };
  connection.open();
  state.close = () => connection.close();
  return state;
}

const opened = async (client, times) => {
  while (client.opened < times || !client.session) await sleep(100);
};

async function callAll(clients) {
  for (const from of clients)
    for (const to of clients) {
      const res = JSON.parse(
        await within(from.session.call(`echo.${to.name}.${run}`, [], { a: 1 }), 10000, `${from.name} calls ${to.name}`)
      );
      if (res.name !== to.name || res.kwargs.a !== 1) throw Error(`wrong answer ${JSON.stringify(res)}`);
    }
  const [pub, sub] = [clients[0], clients[clients.length - 1]];
  const got = new Promise(resolve => {
    sub.session.subscribe(`packages.${run}`, args => resolve(args[0])).then(() =>
      pub.session.publish(`packages.${run}`, ["hello"])
    );
  });
  if ((await within(got, 10000, "publish")) !== "hello") throw Error("wrong event");
}

// A one-shot caller over Node's own WebSocket, as the newer packages do it
function nodeWebSocketCall(procedure) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, ["wamp.2.json"]);
    ws.onerror = e => reject(Error(`Node WebSocket: ${e.message || "could not connect"}`));
    ws.onopen = () => ws.send(JSON.stringify([1, realm, { roles: { caller: {} } }]));
    ws.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg[0] === 2) ws.send(JSON.stringify([48, 1, {}, procedure, [], { a: 1 }]));
      else if (msg[0] === 50) {
        ws.close();
        resolve(JSON.parse(msg[3][0]));
      } else reject(Error(`Node WebSocket: ${data}`));
    };
  });
}

(async () => {
  const clients = ["autobahn-18", "autobahn-20", "autobahn-22"].map(connect);
  const check = async times => {
    for (const c of clients) await within(opened(c, times), 120000, `${c.name} connects`);
    await sleep(500); // the registrations
    await callAll(clients);
    console.log(`ok   ${clients.map(c => c.name).join(", ")}: call, register, publish`);
    if (typeof WebSocket === "undefined") return;
    const res = await within(nodeWebSocketCall(`echo.autobahn-22.${run}`), 10000, "Node WebSocket");
    if (res.name !== "autobahn-22") throw Error("Node WebSocket: wrong answer");
    console.log(`ok   Node ${process.version} WebSocket: call`);
  };
  await check(1);
  if (withRestart) {
    console.log("READY for the restart");
    await check(2);
    console.log("ok   all reconnected after the restart");
  }
  process.exit(0);
})().catch(e => {
  console.log(`FAIL ${e.message}`);
  process.exit(1);
});
