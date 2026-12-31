# voda 3.0.4 - guide for coding agents

voda runs JavaScript files as coroutines on a native C++ runtime. This file tells a coding agent how the
system works, what the API is and how to use it. The voda build generates it from the documentation of the
modules and plugins it contains, so it describes exactly the version it was installed with.

**How to read it.** Read everything above the first `# API:` heading. The rest is the complete reference, too long
to read in full. The `voda` command prints the parts:

```sh
voda docs               # this guide, up to the first "# API:" heading
voda docs voda:fs       # the API of one module or plugin, also "fs" or "sqlite.plugin"
voda docs sleepAsync    # every line with this text: look here before you write a helper
```

Read the section of every module you use. Do not guess a name, an option or an import: if it is not in this file,
voda does not have it. Links to scripts start in the folder of this file, `docs/` of the installation. Every linked
script runs as it is; read the closest one before you write new code.

## What is different from Node, Deno, Bun and browsers

- voda is not Node: there is no `require`, `process`, `Buffer`, `module`, npm or `node_modules`, and no `node:`
  modules except `node:timers` and `node:timers/promises`.
- It is no browser either: there is no `WebSocket`, `Worker`, `Intl` or
  `WebAssembly`.
- Every script is an ES module of plain JavaScript, with top-level `await`. TypeScript and JSX do not load.
- The globals are the language itself and `console`, `script`, `parent`, `crypto`, `URL`, `URLSearchParams`, `URLPattern`,
  `TextEncoder`, `TextDecoder`, `DOMException`, `structuredClone`, `queueMicrotask`, `atob`, `btoa`, the timers, `fetch`, `Headers`,
  `Request`, `Response`, `FormData`, `EventTarget`,
  `Event`, `CustomEvent`, `ErrorEvent`, `MessageEvent`, `PromiseRejectionEvent`, `AbortController`, `AbortSignal`,
  `MessageChannel`, `MessagePort`, `ReadableStream`, `WritableStream`, `TransformStream` with their readers, writers,
  controllers and queuing strategies, `TextEncoderStream`, `TextDecoderStream`, `Blob`,
  `File`, `CompressionStream`, `DecompressionStream`, `performance`, `navigator`, `reportError`
  and `self`.
  Everything else is imported.

| Instead of | Use |
|---|---|
| `axios`, `node:http` as a client | the global `fetch(url)`, with `AbortSignal.timeout(ms)` for a time limit |
| `http.createServer()` | `new server().start(handler, port, host)` from `"voda:net:http"` |
| `fs.readFileSync(name, "utf8")` | `new file(name).read()` from `"voda:fs"`, then `new TextDecoder().decode(bytes)` |
| `child_process` | `process` from `"voda:async"` |
| `worker_threads`, `Worker` | `task` or `thread` from `"voda:async"` |
| `process.argv` | `--json '{...}'`, the argument of the default function |
| `process.env.NAME` | `script.env("NAME")` |
| `os.hostname()`, `os.cpus().length`, `process.platform`, `process.arch`, `process.pid`, `process.memoryUsage()` | `script.hostname`, `script.cpu_count`, `script.os`, `script.arch`, `script.pid`, `script.process_stats` |
| `process.exit(code)` | return the exit code from the default function |
| `jest`, `bun:test` | `"voda:test"` |

## Do not write what voda has

These are often written by hand. Use what is there: it is shorter, tested, and most of it is native code.

| Do not write | Use |
|---|---|
| `new Promise((resolve) => setTimeout(resolve, ms))`, a `wait()` or `delay()` helper | `await sleepAsync(ms)` from `"voda:utils"`, or `sleep(ms)` in a script that does one thing |
| reading `/etc/hostname` or `/proc`, starting `hostname`, `nproc`, `uname` or `env` | the global `script`: `hostname`, `cpu_count`, `os`, `arch`, `pid`, `env(name)`, `process_stats` |
| `setInterval()` that corrects its own drift | `timer` from `"voda:async"` |
| `Date.now()` before and after, to measure | `stopwatch` from `"voda:utils"` |
| `clearInterval(t)` or `t.stop()` in a `finally` | `using t = setInterval(...)`, `using t = new task(...)` |
| a worker pool, a limit of parallel jobs | `new task(file, {concurrency: 4})` |
| request ids to match messages with replies | `sendAsync()`: what `onmessage` returns is the reply |
| a class that keeps a list of listeners | `extends EventTarget` |
| a flag or callback that cancels work | `AbortController` and its `signal`, `AbortSignal.timeout(ms)` |
| an event bus between scripts | `source` and `sink` from `"voda:async"` |
| a buffer that splits a stream into lines | `readLine()`, `readUntil()` of a connection; a `process` gives `onmessage` whole lines |
| a race against a timer around a network call or a child process | the `timeout` option of the client, server or `process` |
| a loop that sends a file, a table of content types | `sendFileAsync()` |
| a random id, a deep copy | `crypto.randomUUID()`, `structuredClone()` |
| signing or checking a JSON Web Token, making a test certificate | `jwt`, `certificate` from `"voda:crypto"` |
| a binary format for objects | `cbor`, `msgpack` and others from `"voda:convert"` |
| a fake function that counts its calls | `mock()`, `spyOn()` from `"voda:test"` |

## Running a script

```sh
voda main.voda                          # a .voda, .js or .mjs file
voda --json '{"port": 8080}' main.voda  # the argument of its default function
voda test cart.test.voda                # its tests, see voda:test
voda --confine data main.voda           # folder limits: files only in data/
voda init shop                          # a new app: main.json, main.voda, lib/, img/, tests/
voda shop                               # runs the app in this folder, with its limits
voda test shop                          # its tests, every *.test.voda
voda pack shop                          # shop.vapp, one signed file, see voda:app
voda shop.vapp                          # runs it, when you accept its signer
voda https://example.com/shop.vapp      # downloads it, asks once, runs it; later also: voda shop
voda --allow-signers a1ec...be32 --yes https://example.com/shop.vapp    # the same on a server, without the question
voda --help
```

`voda` is `bin/voda` of the installation, this file is in its `docs/`.

```js
export default async function (args) {
    console.log(`hello ${args?.name ?? "voda"}`);
    return 0;
}
```

- The top level runs first, then the default function with the value of `--json`, or `undefined` without it.
- A returned number is the exit code, `false` is 1, a string or an object is printed. An uncaught error is logged
  and the exit code is 1.
- The script ends when nothing is pending: timers, I/O, servers and tasks keep it running. Close what you open, or
  it never ends.
- An error thrown in a callback ends the script. A rejected promise that nobody handles is only logged.

## Imports

| Name | Loads |
|---|---|
| `"voda:fs"`, `"voda:net:http"` | a built-in module |
| `"sqlite.plugin"` | a native plugin, from the script, `lib/` or `bin/` folder |
| `"./lib/greet.voda"` | a file relative to the importing file; write the extension |
| `"greet.voda"` | a file of the main script's folder, then of `lib/` and `bin/` |

`import.meta.url` is the `file://` URL of a module, `import.meta.main` is `true` in the file that was started.
A relative file name given to `voda:fs` starts in the current folder, or in `data` with folder limits, not next to
the script.

## How it works

A **script** has its own JavaScript engine: globals, modules and objects are never shared between scripts. It runs as
a stackful coroutine on one thread, and many scripts share a thread. So a script has no data races, and it can wait in
the middle of any function without `await`.

**Calls that wait** mostly have two names for the same work:

| Form | While it waits | Use it |
|---|---|---|
| `read()`, `query()`, `sleep()` | this script stands still: no callback, timer or promise of it runs. Other scripts go on | in a script that does one thing from top to bottom, such as a task that serves one connection, or the default function of a `coro` |
| `readAsync()`, `queryAsync()`, `sleepAsync()` | this script goes on, the call returns a `Promise` | in a script that serves several clients, or does several things at once |

**The one deadlock to avoid:** a bare call must never wait for something that its own script has to do. A client and
a server in one script need the `Async` forms on both sides. Calls that wait for another script (a task's result, a
reply to a message) only have an `Async` form.

**A `coro` is different:** each run of its default function has a stack of its own, so a bare call pauses only that run.
A server can run one handler per request with bare calls. Do not mix them with `await` there: after an `await` the
function has left its stack, and a bare call holds up the whole script. File calls of `voda:fs` always do.

`async` functions do not make code parallel: a long loop still stops its script. Parallel work needs a `task`.

| You need | Use | Why |
|---|---|---|
| CPU work in parallel, or one script per connection | `task` | runs on a pool with one thread per core, so thousands of instances are fine |
| a blocking or long-lived worker of its own | `thread` | a dedicated OS thread per instance |
| a page or plug-in script that is loaded once and called often | `coro` | runs inside the calling script and shares its thread: a loop in it stops the caller, a bare waiting call only its run |
| another program | `process` | a child process with its output as lines |
| one value for many listeners | `source`, `sink` | named broadcast inside the process |
| an exact period | `timer` | does not drift, `setInterval()` does |

Tasks and threads do not share memory. Arguments, results and messages are structured clones: a class instance
arrives as a plain object, a function or a connection cannot be sent (`DataCloneError`). List a large `ArrayBuffer` in
`{transfer: [buffer]}` when the sender no longer needs it.

## Design

**Architecture**

- Keep the main script small: it reads its arguments, makes the objects, connects them and returns the exit code. The
  logic is in modules next to it.
- Choose where code runs before you write it, with the table above. Waiting for many things is one script with `Async`
  calls; computing is a `task`. Do not start a task only to wait.
- Give a module what it needs as arguments, such as an open connection or a folder, instead of letting it make them. A
  test can then pass a small fake.

**Objects**

- Write a class for something that has state or owns a resource, and a plain function for everything else. No base
  classes, factories or managers with one user.
- One object owns each connection, file or database. It keeps it in a `#private` field and closes it in
  `[Symbol.dispose]()`, so that its user writes `using`.
- Return expected outcomes, such as "not found" or a close code. Throw for failures, never to jump out of a loop.

**Speed**

- JavaScript is interpreted, there is no JIT compiler: a loop over the bytes of a large buffer is slow. Let native code
  do it: `set()`, `slice()` and `indexOf()` of typed arrays, `TextDecoder`, `JSON`, `crypto.subtle`, SQL, a plugin.
- Make a `client`, `task`, database and prepared `statement` once and use it many times. For many requests to one host
  open one connection with `connectAsync()` and call `requestAsync()` on it.
- Start independent work together: `await Promise.all([...])`, not one `await` after the other. Reads or writes on one
  connection stay one at a time.
- Collect small writes and send them as one. Put many database writes into one transaction.
- Measure with `stopwatch` or `bench.plugin` before you make code longer to make it faster.

## Recipes

Each block is a complete file.

### HTTP server, many connections in one script

```js
import {server} from "voda:net:http";

export default function (args) {
    const listener = new server({timeout: 30000});
    const port = listener.start(async (peer) => {
        for (let request; (request = await peer.readAsync()) !== null; ) {
            if ("POST" === request.method && "/echo" === request.path) {
                await peer.respondAsync(200, {got: request.json});
            } else {
                await peer.respondAsync(404, {error: "not found"});
            }
        }
    }, args?.port ?? 8080, "127.0.0.1");
    console.log(`http://127.0.0.1:${port}`);
}
```

The handler is called once per **connection** and loops over its requests; `null` is the end of the connection. An
object is sent as JSON. For CPU work per request pass a task instead of the function,
`listener.start(new task("./worker.voda"), port)`, and let its default function read and respond with the bare calls:
[serving.voda](net/serving.voda), [serving_worker.js](net/serving_worker.js).

### HTTPS request

```js
import {client} from "voda:net:https";

export default async function (args) {
    const http = new client({timeout: 10000});
    const response = await http.requestAsync(args.url, {method: "GET", headers: {accept: "application/json"}});
    if (200 !== response.status) {
        throw new Error(`${args.url}: ${response.status}`);
    }
    console.log(response.header("content-type"), response.text.length);
}
```

A status like 404 is a normal response, only a failed transfer rejects. `response.json` and `response.text` are
properties, not functions. `json` throws for text that is not JSON and for more than 1000 nested levels.

### Files

```js
import {createDirectories, exists, file} from "voda:fs";

function readText(name) {
    const input = new file(name);
    try {
        return new TextDecoder().decode(input.read());
    } finally {
        input.close();
    }
}

function writeText(name, text) {
    const output = new file(name, "wb");
    try {
        output.write(text);
    } finally {
        output.close();
    }
}

createDirectories("out");
writeText("out/config.json", JSON.stringify({port: 8080}));
console.log(exists("out/config.json"), JSON.parse(readText("out/config.json")).port);
```

### Work on all cores

```js
// sum.js - one instance per job, each with globals of its own
export default function ({n}) {
    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        sum += i;
    }
    return sum;
}
```

```js
// main.voda
import {task} from "voda:async";

const worker = new task("sum.js");
const sums = await Promise.all([10, 20, 30].map((n) => worker.runAsync({n})));
console.log(sums);
```

Make one `task` for a file and run it many times; `new task("sum.js", {concurrency: 4})` limits how many instances run
at once. More in [task.voda](async/task.voda), messages in both directions in [messages.voda](async/messages.voda).

### Database

```js
import {sqlite} from "sqlite.plugin";

const db = new sqlite(":memory:");
try {
    db.exec("CREATE TABLE people(id INTEGER PRIMARY KEY, name TEXT)");
    db.exec("INSERT INTO people(name) VALUES(?)", ["Ada"]);
    console.log(db.queryOne("SELECT id, name FROM people WHERE name = :name", {name: "Ada"}));
} finally {
    db.close();
}
```

### Tests

```js
import {describe, expect, test} from "voda:test";

describe("sum", () => {
    test("adds", () => expect(1 + 2).toBe(3));
    test("rejects", async () => {
        await expect(Promise.reject(new Error("no"))).rejects.toThrow("no");
    });
});
```

Save it as `sum.test.voda` and run `voda test sum.test.voda`. The exit code is 0 when no test failed.

### An app

An app is a folder that becomes one signed file. `voda init shop` makes it: `main.json`, `main.voda`, `lib/`, `img/` and
`tests/`. Run it with `voda shop` while you write it.

```json
{
    "name": "shop",
    "version": "1.0.0"
}
```

```js
// main.voda
import {exists, file} from "voda:fs";

export default function () {
    const {name, version} = script.app.info;        // main.json
    if (!exists("settings.json")) {                 // in the data folder of the app
        const output = new file("settings.json", "wb");
        output.write(JSON.stringify({currency: "EUR"}));
        output.close();
    }
    console.log(`${name} ${version} keeps its files in ${script.options.data}`);
}
```

- `script.app.get("img/logo.png")` is a packed file as an `ArrayBuffer`, `undefined` when there is none. `voda:fs` reaches
  only the data folder.
- It has the network and plugins only when `main.json` asks for them, and never environment variables or child processes:
  `"permissions": {"network": true, "plugins": ["sqlite"]}`. Ask only for what the app uses: the user sees the list.
- Raise `version` with every change that you give to others: voda refuses an older one.
- `voda pack shop` leaves out tests and hidden files. Never put a secret into an app: everybody who has the file can read it.

A script starts an app with `new task(await app.openAsync("shop.vapp"))`. All of it: `voda docs voda:app`.

## Best practices

1. **Choose one form per script.** A script that serves several clients uses only `Async` calls. A task that serves one
   connection uses the bare calls, which need no `await` and read from top to bottom.
2. **Await every promise** or give it a `catch()`. The runtime only logs a rejection that nobody handles.
3. **Close what you open** in `finally`: files, databases, servers, clients. `task`, `thread`, `coro`, `sink` and
   `timer` work with `using`; `file` does not.
4. **Give clients a `timeout`.** Without one a client waits forever, except
   `request(url)` of an HTTP client: 30 s. An HTTP server drops a silent client after 30 s.
   A TCP, TLS or WebSocket server keeps quiet clients: give it a `timeout` if its clients have to talk.
5. **End every HTTP/2, HTTP/3 and gRPC request**, also when its handler fails: `stream.reset()` or
   `call.finishAsync(status.INTERNAL)` in the `catch()`. Otherwise its client can wait forever.
6. **Keep heavy work out of a script that serves others.** Put it in a task and `await runAsync()`.
7. **Send data, not objects with behavior.** Send plain objects, arrays, `Map`, `Set` and buffers between scripts.
8. **Bind SQL parameters** (`?`, `:name`), never build SQL from input. Do not mix async calls into an open transaction.
9. **Treat file names from outside as hostile.** Without folder limits `sendFileAsync(root + request.path)` also sends
   `/../../secret.txt`: refuse a path with a `..` segment, as [send_file.voda](net/send_file.voda) does. Better, start
   the script with `voda --confine <folder>`, or give a `task` or `coro` a folder with
   `{options: {data: folder}}`: then `..`, absolute paths and links that lead outside are refused by every call. The
   limits protect trusted scripts from bad names; they are no sandbox for hostile code.
10. **Keep `verify` on.** For a self-signed certificate pass it as `ca` instead of turning the check off.
11. **During development** sources are cached in the process: `{options: {is_cached: false}}` on a task reads its files
    again on every run.
12. **Test with `voda:test`** and bind servers to `127.0.0.1` with port `0`; `start()` and `listen()` return the port.
13. **Check a plugin before you depend on it.** The list below is what this build contains.

Before you finish: look up each helper you wrote in the table of what voda has and with `voda docs <word>`. Run the
script with `voda`, look at the exit code and the log, and run its tests. A script that does not end still has
something open.

## C++

- **A plugin** is a shared library `<name>.plugin` that adds classes and functions to JavaScript: `core_js.hpp`,
  [plugin.cpp](cpp_demo/plugin.cpp) and its [CMakeLists.txt](cpp_demo/CMakeLists.txt).
- **A host program** runs script text with `voda_eval()`, or signed apps that it talks to with `voda_create()`:
  `voda_js.h`, [host.cpp](cpp_demo/host.cpp).
- No exception leaves a plugin. JavaScript values stay on the thread of their script. A call that waits returns
  `voda::promise<T>` and is bound with `VODA_JS_WAITING`, which gives it both names.

The sections `cpp_demo`, `core_js` and `voda_js` describe both.

## Modules and plugins of this build

- **core_js** (library — the JavaScript engine and module loader): QuickJS with the voda module system. The examples show the engine itself and the always-present `script` global.
- **voda_js** (library — the runtime: scripts, coroutines and the pool): The runtime that loads scripts and runs them as coroutines. It also exposes the `script` global described in the core_js library. Script spawning lives in `voda:async`.
- **global** (always-loaded globals): The `console` global, Node.js-compatible timers, URL, URLPattern, text encoding, and Base64 APIs.
- **utils** (import … from `"voda:utils"`): Loaded on first import. It provides the `logger` and `stopwatch` classes and the cooperative `sleep` functions.
- **async** (import … from `"voda:async"`): Child processes with line-oriented output, scripts on shared or dedicated workers that talk to their parent with messages, scripts that run inside the calling one, named in-process sources and sinks, and a precise timer.
- **crypto** (`globalThis.crypto` · `import {certificate, jwt, ssl} from "voda:crypto"`): Web Crypto, X.509 certificates, JSON Web Tokens and verified TLS contexts backed by BoringSSL. The global `crypto` is available at startup; `voda:crypto` loads on first import.
- **convert** (import … from `"voda:convert"` — json, cbor, msgpack, bson, ubjson, bjdata): Converts JS objects to bytes and back: as UTF-8 JSON text or in one of the binary formats. Use it to store a value in a file or a database, or to send it over a socket. Loaded on first import.
- **fs** (import * as fs from `"voda:fs"` — or `import {file, path} from "voda:fs"`): `std::filesystem` and file streams, exposed as JS classes and functions. Paths convert to strings with `toString()`; errors are thrown as JS exceptions.
- **net** (import {client, server} from `"voda:net:<protocol>"`): Open a client connection or listen for peers. Choose a byte stream, datagrams, HTTP, WebSocket, HTTP/2, QUIC, HTTP/3 or WebTransport.
- **test** (import … from `"voda:test"`): The built-in test runner, in the style of `bun:test` and Jest: register tests with `test()` and `describe()`, check values with `expect()`. The module is written in JS and compiled at its first import.
- **app** (import {app} from `"voda:app"`): An app is a folder with `main.json` and `main.voda`. `voda pack` makes one signed file of it, `<name>.vapp`, and voda runs it when you accept its signer and nobody changed it.
- **web** (always-loaded globals): The Web Platform APIs of ECMA-429 (WinterTC): events, abort signals, streams, `fetch()` with its classes, `Blob` and `File`, compression, message channels, the error events of the global scope, `performance` and `navigator`.
- **media** (plugin — import … from `"media.plugin"`): Audio capture and playback with [miniaudio](https://miniaud.io/), plus image files, audio and video frames and [libyuv](https://chromium.googlesource.com/libyuv/libyuv/) pixel operations. One library, `lib/media.plugin`, with miniaudio, libyuv, libjpeg-turbo, libspng and libwebp linked into it; libvoda itself has no media code, so scripts that do not import it do not load it.
- **FFmpeg** (plugin — import … from `"FFmpeg.plugin"` — built with `VODA_BUILD_FFMPEG_PLUGIN` (on by default)): FFmpeg 9, loaded at run time. The plugin links no FFmpeg library: it loads the FFmpeg that is installed, and offers only what that build has.
- **llama-cpp** (plugin — import … from `"llama-cpp.plugin"` — built with `VODA_BUILD_LLAMA_PLUGIN` (on by default)): Language models in GGUF files with llama.cpp, loaded at run time. Prompts take text, images, audio and video; the samples of the other plugins can be used as they are.
- **WebRtc** (plugin — import … from `"WebRtc.plugin"` — built with `VODA_BUILD_WEBRTC_PLUGIN` (on by default) when the prebuilt WebRTC is found at `VODA_WEBRTC_DIR`): WebRTC (M160) peer connections that send and receive voda samples, and data channels. Video and audio go in and out as `video_sample` / `audio_sample` objects of any plugin (media `libyuv`, FFmpeg, a microphone); the codecs are WebRTC's own, or those of a codec factory such as `ffmpeg.codec_factory()`.
- **skia** (plugin — import … from `"skia.plugin"` — built with `VODA_BUILD_SKIA_PLUGIN` and the prebuilt Skia m160 archives (`VODA_SKIA_DIR`)): 2D drawing on video samples with Skia's CPU raster backend: a `canvas` draws shapes, paths, images and text with a `paint` on a video sample of any format - straight into the memory of an `argb`, `abgr` or `gray8` sample, through a layer for the other RGB layouts and for YUV (see YUV samples); shaders, filters and path effects change how. Text is shaped with HarfBuzz and laid out with Skia's paragraph module. A `recorder` records draw calls into a `picture` to replay on every frame.
- **leveldb** (plugin — import … from `"leveldb.plugin"`): LevelDB key/value storage with Snappy compression. LevelDB is downloaded and built by the plugin's own CMakeLists and linked statically. Snappy is built in `third_party/` and linked statically into the plugin.
- **sqlite** (plugin — import … from `"sqlite.plugin"`): SQLite key/value storage and SQL. SQLite 3.55.0 is downloaded and built by the plugin's own CMakeLists; the plugin links it statically.
- **rocksdb** (plugin — import … from `"rocksdb.plugin"`): RocksDB key/value storage with Snappy compression, column families, merge operators, snapshots, iterators and checkpoints. RocksDB is downloaded and built by the plugin's own CMakeLists and linked statically. Snappy is built in `third_party/` and linked statically into the plugin.
- **benchmark** (plugin — import `benchmark` from `"bench.plugin"`): Google Benchmark exposed to scripts. Register JavaScript cases, then run them; Google Benchmark prints its usual table. Every script has its own case registry — cases never leak between scripts or threads.
- **cpp_demo** (C++ — `core_js.hpp` and the installed runtime): A minimal plugin built outside the voda source tree. It uses only the installed `include/` headers and runtime library (`lib/voda.lib` on Windows), with a small CMake project.


# API: core_js

library — the JavaScript engine and module loader

QuickJS with the voda module system. The examples show the engine itself and the always-present `script` global.

## Language

Modern JavaScript: `let`/`const`, arrow functions, destructuring, spread, optional chaining, classes with private fields, `Map`/`Set`, promises, and top-level `await` in modules.

## Modules

| Form | Behavior |
|---|---|
| `import {name} from "greet.voda"` | named exports of a local file, searched in the script, libraries and executable folders |
| `import {name} from "./lib/greet.voda"` | a name starting with `./` or `../` is relative to the folder of the importing module |
| `import * as helpers from "greet.voda"` | namespace import |
| `export const`, `export function` | named exports |
| `export default value` | default export; a spawned script resolves to it |
| `import {image} from "media.plugin"` | a native plugin; every import of the same name in a script — static, dynamic, from another module — gets the same module and the same classes. Each script and task has a module of its own; a failed import is tried again on the next one |

Relative module names without `./` or `../` are searched in the script, libraries and executable folders, in that order. An absolute path selects just that file. A script module is named by the absolute path of the file it resolves to, so a file is one module however it is imported — bare, relative, absolute or by `file://` URL — and is evaluated once. A name that matches no file keeps its spelling in the error. Sources, bytecode and native plugins use the same precedence on a warm or cold cache. A missing text module raises a `ReferenceError` with its path. A `file://` URL names a file by its absolute path, percent-encoded (`import.meta.url` is one); any other name is a path as written, spaces included. `script.flush(true)` clears the process-wide caches (sources, bytecode, native plugins and the small files `sendFile` serves); a runtime retains the native libraries needed by its QuickJS finalizers until teardown is complete.

A `.plugin` library stays loaded while anything holds it: a runtime that imported it, a call of it that is still waiting, or an object it made (a sample, packet or buffer sent to another task or kept by another plugin). A runtime that ends unloads nothing. The pool watchdog unloads a library nothing has held at two of its ticks in a row (every 5 s, so 5–10 s after its last use); a later `import` loads it again. When the process ends every library is released. In C++ a plugin makes the objects it hands out with `voda::js::make_object<T>(…)` (`core_js.hpp`), which ties them to its library — see `docs/cpp_demo`.

## import.meta

Every `.voda`, `.js` and `.mjs` module, and every `.plugin` module, gets `import.meta` from the loader:

| Property | Value |
|---|---|
| `import.meta.url` | the `file://` URL of the file the module was loaded from: absolute, normalized, percent-encoded. For a `.plugin` module, the library file. A main script with no file (source passed to `voda_eval()` under a name that is not a file in its folder) gets its name instead. In a signed app: `vapp://shop/lib/cart.voda` |
| `import.meta.main` | `true` in the module a script starts with: the main script, and the file of each `task` instance. `false` in every imported module |

A module loads files next to itself, wherever the importer is, by resolving against its own URL:

```
// lib/finder.voda
export async function loadSibling() {
    return await import(new URL("./deep/leaf.voda", import.meta.url).href);
}

if (import.meta.main) {
    console.log("run directly, not imported");
}
```

A relative name in a static `import` (`"./deep/leaf.voda"`) is already resolved against the importing module. The `file://` URL of a module, its path and a relative name for it all load the same module. The main script itself is compiled under its name, so a module that imports the main script back gets a second instance of it. `import.meta` is set again on each load, so modules read from the bytecode cache have it too.

From C++ (`core_js.hpp`):

| Function | Behavior |
|---|---|
| `char* module_normalize(JSContext*, char const* base, char const* name, void*) noexcept` | the runtime's QuickJS module normalizer: the name `name` imported from module `base` loads as. A script is its absolute file path; other names are joined to `base`'s folder when they start with `.`; an invalid `file:` URL throws `TypeError` |
| `voda::string file_url(voda::path const& file)` | the `file://` URL of `file`, made absolute and percent-encoded |
| `bool set_import_meta(JSContext*, JSModuleDef*, std::string_view url, bool is_main) noexcept` | sets `url` and `main` on any module; `false` with the exception pending in the context on failure |
| `std::optional<voda::string> import_meta_url(JSContext*, JSModuleDef*)` | the module's `import.meta.url`; `nullopt` when it has none (built-in C++ modules). A binary plugin reads its library's location with it from its module init function or any code that holds its `JSModuleDef` (`plugin::get_module()`): the loader sets the URL before the module is initialized |
| `options::file` | the main script's file: its `import.meta.url`. `voda_eval()` sets it to `path/name` when that file exists, and `task` to the started file. In a signed app it is the name in the app. When it is empty, the url is `options::name` |

A default export whose value is a function is not supported when the script is run directly; use named exports instead. Default values and objects work.

## C++ calls that take a file name

A script can have folder limits. The runtime cannot see what a plugin opens, so every function that takes a file name checks it, on the script's thread while it reads its arguments, and then uses the name it got back:

```cpp
//  as an argument type
static voda::promise<int64_t> file_size(file_name<file_access::read> const& name);

//  anywhere else on the script's thread
auto const file = allowed_name(ctx, name, file_access::write);     // UTF-8 text
auto const path = allowed_path(ctx, path, file_access::write);     // voda::path
```

| `file_access` | For | With limits allowed in |
|---|---|---|
| `read`, `write` | the contents of a file | `data`; `read` also in `shared` |
| `read_entry`, `write_entry` | a directory entry: a link itself, not its target | the same, but not `data` itself for writing |
| `write_tree` | removing a folder that is a database | below `data` |
| `library` | native code; a relative name starts in `libs` | `libs`, `exec` |
| `link` | creating a link | nowhere |

They throw when the limits do not allow the name; without limits it comes back unchanged. `calling_options(ctx).limited` tells whether the calling script has limits, for a library that opens files by itself. Check before looking into a cache that scripts share.

A signed app uses the network only when its `main.json` says so. A plugin that opens connections calls `check_network(ctx)` first, which throws when the calling script may not.

## C++ calls that wait

A bound C++ function that returns `voda::promise<T>` (`<voda/promise.hpp>`) waits. `VODA_JS_WAITING(name, fn)` binds it under two names from the one native implementation: `name()` suspends only the calling script until the promise settles and returns its value (or throws its error) — the other scripts of its thread keep running — and `nameAsync()` returns a `Promise`. `T` is any type with an `arg_t<T>` conversion, or `void` (`undefined`). Binding such a function with plain `function<>()` does not compile: a call that waits always has both forms. `function<"nameAsync", &fn, form::async>()` binds the Promise form alone.

The plugin SDK's `<voda/promise.hpp>` is independent of Boost and liburing. Adapt a library's callback with `make_promise<T>()` and its resolver; Asio completion tokens are internal to the runtime. Use `make_resolved<T>(value)` for a ready result (`make_resolved<void>()` for no value), or `make_rejected<T>(code, what)` for a ready failure.

```
//  a blocking library call: runs on one of voda's pool threads for blocking work
static voda::promise<int32_t> slow_add(int32_t a, int32_t b) {
  return voda::blocking([a, b] { return a + b; });
}

//  a callback API: the callback settles the resolver, from any thread
voda::promise<voda::string> fetch(voda::string url) {
  auto [p, r] = voda::make_promise<voda::string>();
  http_.get(url, [r = std::move(r)](std::error_code ec, std::string body) mutable {
    ec ? r.reject(ec, "fetch") : r.resolve(voda::string{body});
  });
  return std::move(p);
}

VODA_JS_WAITING("slow_add", &cpp_demo::slow_add),   //  demo.slow_add(2, 3) === 5
                                                       //  await demo.slow_addAsync(2, 3) === 5
```

| Case | Behavior |
|---|---|
| the promise settles on any thread | the result is converted with `arg_t<T>::set()` on the script's own thread |
| `voda::blocking(fn)` | `fn` runs on a pool thread that runs no scripts. What it throws fails the call: a `std::system_error` keeps its code, anything else becomes an I/O error with its `what()`. What `fn` captured is destroyed before the promise settles. A job still queued when its caller gives up never starts |
| the function throws before returning, an argument does not convert | `name()` throws; `nameAsync()` rejects — it never throws at the call |
| the resolver is dropped unsettled | fails with `ended without a result` |
| the script is stopped while it waits | if cancellation wins, the wait ends at once and `cancelled()` turns true. Register one move-only hook with `on_cancel(voda::handler<void()>)`; it runs once, including if registered after cancellation. A late result is discarded. A running `blocking()` job keeps its plugin loaded until its captures are destroyed |
| a pending `nameAsync()` | keeps the script running until it is settled, like a pending timer |

Capture copies, not `this`: the JS object may be collected before the job runs. A plugin starts no threads of its own; `voda::blocking()` and the resolver cover blocking and callback work. See cpp_demo for every shape.

### Producers with a completion callback

Use `new_async_promise(ctx, start)` when your producer already signals completion. `start` runs immediately. Give the resulting `js_complete_fn` to the producer; it can call it from any thread. Only the first completion settles the promise. The supplied conversion runs on the script thread, or is discarded if the script has ended.

```
return new_async_promise(ctx, [&reader](js_complete_fn complete) {
    reader.read_async([complete = std::move(complete)](voda::string text) {
        complete([text = std::move(text)](JSContext *js) {
            return value::from_string(js, text).release();
        });
    });
});
```

The reader owns its operation through completion. Carry native data across threads; create JS values inside the conversion. A plugin that starts independent native threads must also manage their lifetime through their return from plugin code.

### Ownership at a native binding

- A `value` owns one reference on its context's thread. `create()` duplicates a borrowed argument, `attach()` adopts an owned reference, and `release()` transfers it to the engine or caller. A default-constructed `value` owns nothing. Destroy context-owned values before freeing the context.
- `get()`, `get_property()`, `prototype()`, `stringify()`, `call()` and `call_constructor()` return owned values. Check `is_exception()` before converting the result. Use `get_checked<T>()` to translate a throwing property read into a C++ error at a binding boundary. `array_status()` distinguishes a thrown proxy trap (negative) from a false result (zero). `set<T>()` and `define()` return a negative result with a JS exception pending on failure. `define()` takes ownership of its `value` argument.
- `property_names` owns the enumeration table and its atoms. Its `entries()` view is valid while the table lives. Use `key()` to turn an atom into a JS string, `key_value()` into a string or symbol, `get_own_property()` to inspect an owned descriptor without calling its getter, and `has_own_property()` for a presence check. A descriptor's status is positive for present, zero for missing, or negative with a JS exception pending.
- `try_nonshared_buffer_bytes(value)` borrows a read-only byte span from an ArrayBuffer, a typed array or a DataView, including the view's offset and length. It returns `std::nullopt` for shared, detached or invalid memory. Consume the span before calling into JavaScript again, while the value is alive.
- `structured_clone(ctx, value[, options])` returns an owned graph copy, or a value with a pending exception: cycles, shared references, the structured-clone built-ins and voda objects by reference (a new JS object for the same `object_ptr`). `options.transfer` lists `ArrayBuffer`s to detach and voda objects to take (`take_object`) once the clone succeeded; a writable buffer or sample clones only so, a connection never. Unsupported values raise a `DOMException` named `DataCloneError`. Check `is_exception()` before publishing the result.
- `throw_dom_exception(ctx, name, message)` (`dom_exception.h`) raises a `DOMException`, `make_dom_exception()` makes one to reject a promise with, and `read_dom_exception(ctx, value)` returns its name and message, or `std::nullopt` for any other value.
- `voda::payload` (`<voda/payload.hpp>`, no QuickJS) is a structured value that belongs to no script — the form of task args and messages. The nodes are one flat vector, the strings one pool; voda objects and bytes are shared, never copied, and never change once in a payload, so a payload may be read on many threads at once. Read it with `root()` and its `item`s (`type()`, `size()`, `operator[](key)`, `at(i)`, `key(i)`, `value(i)`, `boolean()`, `integer()`, `number()`, `text()`, `date()`, `object<I>()`, `bytes()`, `buffer()`, `element_type()`, `error_code()`; a missing key or index is undefined, never a throw; `index()` tells shared and cyclic nodes apart). Make one with `payload::record({{"conn", conn}, {"port", 8080}})`, `payload{var}`, `payload::from_json()`, or node by node with `payload::builder` (`add_*()`, `begin()` / `end()`, `add_ref()` for a node seen before; a broken rule throws `std::system_error` and leaves the builder as it was). `to_json()` is for the C API and logs.
- `pack(ctx, value[, pack_objects::move | lend[, transfer]])` returns a payload, or `std::nullopt` with the exception pending: a `DataCloneError` for a function, symbol, promise, proxy, `SharedArrayBuffer`, writable voda buffer or sample, BigInt outside 64 bits or a very sparse array; a getter's own error stays itself. Voda objects move (a connection's owner changes) only when the whole value packed. `unpack(ctx, payload)` returns the JS value or a pending exception; moved in, the bytes it holds alone become ArrayBuffers without a copy. `arg_t<payload>` lets a bound function take or return one; its `get()` throws `DataCloneError: …` as a `std::system_error`.
- `transfer` is undefined or an iterable of ArrayBuffers and voda objects the sender gives up, read from a call's options with `transfer_option(ctx, options, who)` (undefined without options, a pending `TypeError` when they are not an object). Once the value packed, the ArrayBuffers are detached and the voda objects taken out of their JS objects with `take_object(ctx, value)` — a writable buffer or sample may be sent only this way. Only with `pack_objects::move`; a failed pack changes nothing.
- `make_promise_capability()` returns an owned Promise and its resolving functions. Check `promise.is_exception()` before use. `resolvers.settle()` consumes a result, translating a pending JS exception into a rejection. `enqueue_job()` and `new_callback_data()` borrow inputs and let the engine take its own copies. Workers should queue native data, then settle on the script thread while its context is alive.
- A `js_class` factory returns `voda::unique_ptr<T>`, made with `voda::make_unique<T>()`, as in cpp_demo. It is as large as a plain pointer, and its memory comes from the voda allocator. Another return type does not compile. An instance owns its payload after successful construction. For a callback kept in a JS-owned payload, `traced_callback` owns its references through the runtime. The payload's `mark(JS_MarkFunc*) const noexcept` must visit the callback and arguments so QuickJS can collect cycles.

## voda objects

An object of `<voda/objects.hpp>` enters a script through `arg_t<std::shared_ptr<I>>` (a bound function's argument or result, task args, messages) as a JS object of its most derived kind. Every kind has the `object` members; a getter of one kind called on another throws a `TypeError`. The members are written once over the interface, so an object works the same in every script whichever plugin made it; plugins make them with factory functions (`ffmpeg.video_sample()`, `libyuv.frame()` …).

| Kind (`toString` tag) | Interface | Members |
|---|---|---|
| `object` | `iobject` | `name`, `version`, `iid` (16 hex digits), `implements(name[, version = 1])` |
| `buffer` | `ibuffer` | `size`, `writable`, `buffer()` (a copy as ArrayBuffer) |
| `packet` | `ipacket` | a buffer, and `media`, `codec`, `time`, `decode_time`, `duration`, `keyframe` |
| `sample` | `isample` | `time`, `duration` (settable while writable), `planes`, `writable`, `plane(no)` |
| `video_sample` | `ivideo_sample` | a sample, and `format`, `width`, `height`, `rotation`, `color_space`, `color_range` |
| `audio_sample` | `iaudio_sample` | a sample, and `format`, `rate`, `channels`, `layout` (BigInt), `planar`, `frames` |
| `connection` | `iconnection` | `protocol`, `is_open`, `is_secure`, `local_address`, `local_port`, `remote_address`, `remote_port`, `close()` |
| `video_encoder`, `video_decoder`, `audio_encoder`, `audio_decoder` | `ivideo_encoder` … | `codec` (`"h264"` …), `implementation` (`"libx264"` …), `hardware`, `config` (the options of the factory, see below), `info` (`{implementation, formats, sample_formats, alignment, hardware, dynamic_rates}`), `flush()` / `flushAsync()` (an array of everything pending; the codec is ready for a new stream after it, also when it fails), `reset()` (drops what is pending) |
| `video_encoder` | `ivideo_encoder` | `encode(frame[, {keyframe}])` / `encodeAsync()`: an array of the packets that frame gave (0..n - B-frames delay them); `extradata` (a buffer or null); `set_rates({bitrate?, max_bitrate?, fps?})` while encoding, when `info.dynamic_rates` |
| `audio_encoder` | `iaudio_encoder` | `encode(sample)` / `encodeAsync()`: an array of packets (input is cut into `frame_size` samples, so a packet can span inputs); `extradata`, `frame_size` (0: any); `set_bitrate(bits)`, `set_packet_loss(0..1)` |
| `video_decoder`, `audio_decoder` | `ivideo_decoder`, `iaudio_decoder` | `decode(packet)` / `decodeAsync()`: an array of samples; audio: `conceal(frames)` / `concealAsync()` - samples in place of lost packets |
| `video_converter` | `ivideo_converter` | `convert(frame[, to])` / `convertAsync(frame[, to])`: a new `video_sample`; `to` is `{format?, width?, height?, space?, range?}` (1..65535 a side), what is not given comes from `frame`; time, duration and rotation are kept |
| `audio_resampler` | `iaudio_resampler` | `format`, `rate`, `channels` of its output; `resample(sample)` / `resampleAsync(sample)` and `flush()` / `flushAsync()` return arrays of `audio_sample` (0..n each); after `flush()` the next input starts a new stream |
| `codec_factory` | `icodec_factory` | no JS members: native code asks it for codecs (`codecs(type, encoder)`, `video_encoder(config)`, `video_decoder`, `audio_encoder`, `audio_decoder`); the stream's own settings come from the caller's config. JS passes it on, for example to WebRtc.plugin's `peer` |

A codec object works the same in every script and task, whichever plugin made it. The JS object sets the codec's handler on its first call and collects what it gets: each call returns the outputs of its own input, also when scripts share the codec (their calls take turns). The calls of one codec or resampler run in the order in which they were made, also when a script does not await each one; `reset()` does not wait for calls that are still queued. A codec fed by native code (another plugin) is not fed from JS too. A call the implementation can not do (say `set_bitrate()` on an encoder that does not reconfigure) throws `Operation not supported`.

**Codec options** - the same object for every plugin's factory (`ffmpeg.video_encoder({...})`), and what `config` returns; unknown keys and wrong values throw naming the key. C++: `video_encoder_config_of(json)` … and `to_json(config)` in `core_js.hpp`.

| Codec | Options |
|---|---|
| video encoder | `codec` (required: `h264 hevc vp8 vp9 av1 mjpeg` …), `implementation`, `width`, `height` (required, 1..65535), `format` (the input; default: the implementation's first), `bitrate`, `max_bitrate`, `fps` (`30` or `[30000, 1001]`), `keyframe_interval`, `threads` (0..64), `max_b_frames` (0..16, default 0), `qp_min`, `qp_max`, `control` (`cbr vbr crf cqp`), `realtime` (no B-frames, no lookahead), `profile`, `level`, `options` |
| video decoder | `codec`, `implementation`, `width`, `height`, `format` (the output, default: as decoded), `threads`, `options` |
| audio encoder | `codec` (`aac opus mp3 flac pcm_s16le pcm_f32le g711_alaw g711_ulaw`), `implementation`, `format`, `rate`, `channels` (the input, required), `layout`, `bitrate`, `frame_duration` (microseconds), `complexity` (0..10), `application` (`voip audio low_delay`), `fec`, `dtx`, `options` |
| audio decoder | `codec`, `implementation`, `format`, `rate`, `channels`, `layout` (the output; what raw formats need), `options` |

`options` is `{name: string | number | boolean}`, passed to the implementation as text (FFmpeg AVOptions: `{preset: "veryfast", crf: 23}`).

The codec interfaces deliver their outputs to a `voda::handler` set once with `set_handler()`, before the first `encode()` / `decode()`: 0..n outputs per input, during the call or later from another thread (hardware); `flush()` returns after every pending output reached the handler. One caller at a time for the calls that change the codec; the `const` ones are thread safe. Errors are `std::error_code`s, never exceptions. Configs (`video_encoder_config` …) name an `implementation` or leave it empty to let the codec of `id` choose.

## Web IDL bindings

Web-standard classes (`URL`, `URLSearchParams`) need Web IDL behavior that the bindings above do not give: a thrown `toString()` must reach the caller unchanged, a missing argument or a foreign receiver is a `TypeError`, and prototypes carry `Symbol.toStringTag` and `Symbol.iterator`. These entries take the raw call as `js_args` and return a `value`:

```
value get(js_args const& args) const;      //  method or getter
value set(js_args const& args);            //  setter: args[0] is the new value
static value parse(js_args const& args);   //  free or static function
```

| Entry | Behavior |
|---|---|
| `web_function<"name", &fn, required>()` | Writable, enumerable, configurable method or free function; `length` is `required`. Fewer arguments throw `TypeError` ("N arguments required, but only M present") before the call. |
| `web_property<"name", &get[, &set]>()` | Enumerable, configurable accessor; read-only without a setter. |
| `alias<"key", "target">()` | Another key for an entry earlier in the list, the same function object: `alias<"[Symbol.iterator]", "entries">()`. |
| `to_string_tag<"Name">()` | Non-enumerable, non-writable, configurable `[Symbol.toStringTag]`. |

A member is called only with a receiver of its own class, otherwise it throws `TypeError` ("Class.name: illegal invocation"). The returned `value` is handed to JS as it is: return `value::exception()` after a conversion left its exception pending, or the result of `js_throw_type_error()`; a default `value{}` is `undefined`. A C++ exception becomes an `InternalError` naming the call (`std::bad_alloc` an out-of-memory error).

`js_args` views the arguments: `size()`, `at(i)`, `self()` (the receiver, or `new.target` in a constructor), `as<T...>()`, `string(i)` and `usv(i)`. `usv()` and `to_usv_string(ctx, val)` convert to a USVString: UTF-8 with lone surrogates replaced by U+FFFD, or `std::nullopt` with the conversion's exception pending.

A `js_class` payload with `static voda::unique_ptr<T> create(js_args const&)` is a Web IDL class: `static constexpr int required_arguments` (default 0) is checked first and is the constructor's `length`; `create()` returns `nullptr` with its exception pending to fail (without one the constructor throws `ReferenceError`); the prototype has no `_info_` record. Any `js_class` may add `static entries_t get_static_entries()` for functions on the constructor. Subclasses work through `new.target`.

A native iterator is a handle class whose prototype inherits `%IteratorPrototype%`: `detail::register_handle_class<T>(ctx, T::get_entries(), iterator_prototype(ctx))`, with a `next` entry that returns `iterator_result(ctx, item, done)`. `iterator_method(object)` reads `object[Symbol.iterator]` (`undefined` when absent); `iterator()`, `iterator_next()` and `iterator_close(exception_pending)` walk it. A payload that keeps JS values holds them in `detail::traced_value` and visits them from `mark(JS_MarkFunc*) const noexcept`, so references between payloads, such as a URL and its `searchParams`, are collected as a cycle. For records, `property_names{object, true}` lists string and symbol keys, `key_value()` returns a key as a string or symbol, and `get_own_property()` reports `enumerable()`.

## script global

The always-present `script` object describes the running script, its process and the machine. Nothing has to be imported.

| Member | Value |
|---|---|
| `.name`, `.version`, `.id`, `.ver` | identity of the script |
| `.revision`, `.compilers` | build and compiler metadata |
| `.is_release`, `.is_debug` | build type flags |
| `.os` | the operating system the runtime was built for: `"windows"`, `"macos"`, `"ios"`, `"android"`, `"linux"`, `"freebsd"` or `"unknown"`; use it instead of inspecting paths |
| `.arch` | the CPU architecture the runtime was built for: `"x86_64"`, `"arm64"`, `"arm"`, `"riscv64"`, `"mips64"`, `"ppc64"` or `"unknown"` |
| `.hostname` | the name of the machine in the network, on every system; do not read `/etc/hostname` |
| `.cpu_count` | the number of CPU cores the process may use, at least 1. A `task` pool has this many threads by default, so a script does not need it to start tasks |
| `.pid` | the id of the process |
| `.env(name)` | the text of an environment variable, `undefined` when it is not set. Throws a `TypeError` when the name is not a string, and an `Error` in a script with folder limits |
| `.process_stats` | what the whole process has used so far: `elapsed_msecs` since the runtime was loaded, CPU time as `user_msecs` and `system_msecs`, and physical memory in bytes as `current_rss` and `peak_rss`. A value the system does not tell is 0 |
| `.script_stats` | what the engine of this script holds, also for its `coro`s: sizes in bytes (`malloc_size`, `malloc_limit`, `memory_used_size`, `atom_size`, `str_size`, `obj_size`, `prop_size`, `shape_size`, `js_func_size`, `js_func_code_size`, `js_func_pc2line_size`, `binary_object_size`) and counts (`malloc_count`, `memory_used_count`, `atom_count`, `str_count`, `obj_count`, `prop_count`, `shape_count`, `js_func_count`, `js_func_pc2line_count`, `c_func_count`, `array_count`, `fast_array_count`, `fast_array_elements`, `binary_object_count`). Each read walks all objects of the script: do not read it in a loop |
| `.allocator` | the allocator of QuickJS and the voda containers: `"mimalloc"`, or `"system"` (the platform `malloc`) in a build configured with `-DVODA_BUILD_MIMALLOC=OFF` |
| `.options` | options the script was started with: `name`, `path`, `file` (the script's file, empty when it has none), `libs`, `exec`, `data`, `shared`, `limited`, `allow_plugins`, `ban_plugins`, `allow_signers` (`shared` and the lists only when they are set; see folder limits), `is_cached`, `stackSize` |
| `.app` | the signed app the script runs from: `.get("img/logo.png")`, `.info`, `.files`, `.signer`. `undefined` in other scripts |
| `.leaks` | process-wide counters: `runtimes`, `leaking`, `objects`, `functions` (counted only in Debug builds, for scripts run with `is_cached` false; otherwise only `runtimes` counts and the others stay 0), live pool `threads` (shared and dedicated), and the `dedicated` workers among them. Native helper threads such as io_uring's are not counted |
| `.compile()`, `.flush()`, `.yield()` | script utilities |

## Examples

| Script | Shows |
|---|---|
| [hello.voda](core_js/hello.voda) | values, destructuring, classes, promises, top-level await, Map/Set |
| [modules.voda](core_js/modules.voda) | named exports and namespace imports of a local `.voda` file |
| [greet.voda](core_js/greet.voda) | helper module imported by `modules.voda` |
| [import_meta.voda](core_js/import_meta.voda) | `import.meta.url` and `import.meta.main`, and a module loading a file relative to itself |
| [locate.voda](core_js/locate.voda) | helper module imported by `import_meta.voda` |
| [script.voda](core_js/script.voda) | the `script` global: identity, build, machine, environment, statistics, options, yield |


# API: voda_js

library — the runtime: scripts, coroutines and the pool

The runtime that loads scripts and runs them as coroutines. It also exposes the `script` global described in the core_js library. Script spawning lives in `voda:async`.

## Top-level await

Scripts are modules, so `await` works at the top level. Timers and pending host operations keep the script alive. A top-level await with no remaining work that could resolve it fails with a diagnostic.

## The C API: `voda_js.h`

A program runs scripts through the C header `voda_js.h` of the SDK. It is valid C and C++, and no exception leaves it. There are two ways:

- `voda_eval(source, &opts)` is the simplest form: it runs the text of a script on the calling thread and returns when it and everything it started has ended. Its `parent` is `null`. The `voda` command line uses it.
- `voda_create("shop.vapp", &opts)` checks a signed app and makes a handle, and `voda_run(script)` runs it on the calling thread. The host picks the thread: its main thread, or a thread it starts for each app. Several apps can run at once, each on its own thread, and they share the pool that runs their tasks. While a script runs, any thread may talk to it through the handle. The script's `parent` is the host.

```cpp
voda_options opts = {0};
opts.name = "worker";                      // the app must have this name
opts.allow_signers = "a1ec...be32";        // voda pack printed it; NULL: whom the user accepts
opts.message = on_message;                 // parent.post() / parent.sendAsync() of the script
opts.param = &app;
voda_script* const s = voda_create("worker.vapp", &opts);  // main.voda: parent.onmessage = (n) => n * 2;
std::jthread runner{[s] {voda_run(s);}};   // or voda_run(s) on this thread

voda_value const msg = {.type = VODA_TYPE_I32, .i32 = 21};
voda_send(s, &msg, on_reply, &app);      // on_reply gets 42, on the script's thread
voda_close(s);                             // no more messages: the script ends
runner.join();
voda_release(s);
```

The cpp_demo host runs two apps on their own threads and passes messages between them.

### Functions

| Function | Description |
|---|---|
| `voda_version()` | the version text of the library; do not free it |
| `voda_eval(source, opts)` | runs a script on the calling thread until it and everything it started has ended. `true` when it finished, `false` when it failed or the arguments are invalid. The result comes with `VODA_EVENT_FINISH` |
| `voda_create(app, opts)` | reads and checks a `.vapp` file, or the stored app of this name, which `voda https://...` ran before; never text or a folder. A handle of the app that `voda_run()` runs, or `NULL` when its signer is not accepted, the file was changed, it is older than the last version that ran, it needs more than the options allow or an argument is invalid (the reason is logged). It copies the options and sets the log level of the process |
| `voda_run(script)` | runs the script on the calling thread until it has ended. Every callback of the script runs on this thread. A script runs once: a second call returns `false` |
| `voda_post(script, msg)` | a message to the script's `parent.onmessage`, without an answer. Any thread, also before `voda_run()`: the messages wait and arrive in order. `false` when the message is invalid, the host has closed or the script has ended |
| `voda_send(script, msg, fn, param)` | the same, and `fn(answer, param)` gets what the handler returned (a promise is awaited) or `VODA_TYPE_ERROR` with what it threw. When it returns `true`, `fn` is called exactly once, also with an error when the script ends without answering; when it returns `false`, never. The script runs until its handler has answered; a message that no handler took does not keep it running |
| `voda_close(script)` | ends the host's side, like `instance.close()` of a task: messages sent before still arrive, later ones are refused, and a script that only waits for messages ends |
| `voda_stop(script)` | stops the script and everything it started, with the normal teardown; it then fails with `stopped`. Before `voda_run()` the script stops at once |
| `voda_release(script)` | frees the handle and closes the host's side. A script that runs goes on, and `voda_run()` returns as usual. `NULL` does nothing |
| `voda_reply_send(reply, value)` | answers a `parent.sendAsync()` of the script: its promise is fulfilled with `value`. Any thread, now or later. It frees the reply. `false` when the value is invalid; the promise is rejected with the reason |
| `voda_reply_fail(reply, text)` | answers a `parent.sendAsync()` with an error: its promise is rejected with an `Error` of `text`. It frees the reply |

### Options and callbacks

| `voda_options` | Description |
|---|---|
| `name` | the name of the script; a file of that name in `path` is its file (`import.meta.url`). For `voda_create()` the name the app must have, or `NULL` |
| `args` | JSON text: the argument of the script's default function |
| `path`, `exec`, `libs` | the script, binaries and libraries folders, UTF-8. `NULL` is the current folder. A folder that does not exist is an error |
| `data` | the folder for the files of the script: it reads and writes there, and relative names start there. It must not overlap the other folders. `NULL`: the script has no folder for files, and an app has its own one |
| `shared` | a folder the script can only read, or `NULL` |
| `unlimited` | `false`: the folder limits are on, the script reaches only `data` and `shared` and imports code only from `path`, `libs` and `exec`. `true`: it reaches every file of the process, relative names start in the current folder, and `data` is the system temp folder when `NULL`. An app always has limits |
| `allow_plugins`, `ban_plugins` | the only plugins the script may import, and those it may not, separated by commas: `"sqlite,media"`. An empty `allow_plugins` allows none, `NULL` all. See allowed and banned plugins. An app that needs another plugin does not start |
| `allow_signers` | whose apps may run, separated by commas. Empty: nobody's, `NULL`: whom the user of this machine accepts |
| `event` | `void (voda_event, voda_value const*, void* param)`: once `VODA_EVENT_START` (value null), `VODA_EVENT_ERROR` for each error that does not end the script, `VODA_EVENT_STDOUT` / `VODA_EVENT_STDERR` for console output (with `console_events`), and once `VODA_EVENT_FINISH` |
| `message` | `void (voda_value const* msg, voda_reply* reply, void* param)`: the script's `parent.post()` (`reply` is `NULL`) and `parent.sendAsync()`. The host answers every reply exactly once with `voda_reply_send()` or `voda_reply_fail()`; until then the script's promise waits. Without it, `parent.post()` and `parent.sendAsync()` throw |
| `param` | the `param` of `event` and `message` |
| `stack_size` | the coroutine stack in bytes; 0 is the default (8 MB, 16 MB in Debug) |
| `level` | the log level, `VODA_LOG_LEVEL_TRACE` … `VODA_LOG_LEVEL_OFF`. It is the level of the whole process: the last `voda_eval()` or `voda_create()` sets it |
| `is_cached` | `true` caches sources and bytecode across scripts; `false` for debugging |
| `console_events` | `true`: the console output of the script and its tasks comes as events, see below; `false`: it goes to the process's stdout and stderr |
| `stop_on_signals` | `SIGINT` and `SIGTERM` stop the script, see below |

Callbacks run on the thread of `voda_run()` or `voda_eval()`, while the script waits for them, so they must not block. A GUI host forwards what it needs to its own thread, for example with `PostMessage` on Windows. A callback can call `voda_post()`, `voda_send()`, `voda_close()`, `voda_stop()` and the replies of any script, but not `voda_run()` or `voda_eval()`: from a script's thread they return `false`.

### Values

A `voda_value` is a tagged union: `type` and one of `b`, `i8` … `i64`, `f`, `d`, `str` or `buf`. The same type carries messages, answers and the `FINISH` result.

| Type | Host to script | Script to host |
|---|---|---|
| `VODA_TYPE_BOOL` | `true` / `false` | a boolean |
| `VODA_TYPE_I8`, `I16`, `I32`, `I64` | a Number (a BigInt for an `I64` beyond 2^53) | `I32` for a Number that is a 32-bit integer, `I64` for a BigInt |
| `VODA_TYPE_FLOAT`, `DOUBLE` | a Number | `DOUBLE` for any other Number |
| `VODA_TYPE_STR` | a string, from `str.ptr` and `str.len` | a string |
| `VODA_TYPE_BUF` | an `ArrayBuffer` with a copy of the bytes | an `ArrayBuffer` |
| `VODA_TYPE_JSON` | the parsed JSON text: arrays and objects | everything else, as JSON text. It loses what JSON cannot hold: voda objects and functions become `null`, a `Map` an array of pairs, a `Date` an ISO string |
| `VODA_TYPE_NULL` | `null` | `null` or `undefined` |
| `VODA_TYPE_ERROR` | refused: answer with `voda_reply_fail()` | an error: what a handler threw, a failed script (message and stack) |

The host's values are copied before the call returns. Pointers in a value from a script are never `NULL` for `STR`, `BUF`, `JSON` and `ERROR`, are not NUL-terminated and are valid only until the callback returns: copy them to keep them.

## Embedding and errors

`voda_eval()` and `voda_run()` are synchronous. Call them from a host thread. Their callbacks run on the script's thread: starting another synchronous evaluation there returns `false`. Use a `task` of `voda:async` inside a script or schedule a separate call on a host thread.

The caches of sources, bytecode and plugins are shared by all scripts of the process. They are emptied when the last running script ends; while scripts run, plugins nobody uses are unloaded after a while.

Supply `voda_options.name` and its folder paths as UTF-8, including when embedding the runtime on Windows.

`voda_options.console_events` sends the console output of the script and of every task it starts to the `event` callback: one `VODA_EVENT_STDOUT` for each `log`, `info`, `debug`, `dirxml`, `dir`, `table`, `count` and `time...` call, and one `VODA_EVENT_STDERR` for each `error`, `warn`, `assert`, `trace` and `fatal` (two for `fatal`: the message, then the C++ stack). The value is a `VODA_TYPE_STR`: the text with every line indented by the open groups and no final newline. Like every callback, it runs on the thread of `voda_eval()` or `voda_run()`; the output of each script keeps its order, and all of it comes before `FINISH`. `console.clear()` does nothing then. Without the option, or without an `event` callback, the output goes to the process's stdout and stderr, which is the fastest way and what the `voda` command line uses.

`voda_options.stop_on_signals` makes `SIGINT` and `SIGTERM` stop the script and everything it started — task instances, child processes, timers, sockets — with the same teardown as any stop, then `voda_eval()` or `voda_run()` returns `false` and the `FINISH` error is `interrupted by SIGINT` or `interrupted by SIGTERM`. It is off by default, because an embedding application owns its signals; the `voda` command line sets it, and exits with code 130 for `SIGINT` (Ctrl-C) and 143 for `SIGTERM`.

`console.fatal` and `logger.fatal` print a C++ stack trace with C++23 `std::stacktrace` when the standard library provides it. libc++ 23 has no `<stacktrace>`, so those builds print that the trace is unavailable instead of C++ frames.

The `FINISH` event carries the default export or an error. Throwing or rejecting at the top level fails evaluation. A background promise that remains rejected without a handler at the script loop's microtask checkpoint is reported through the logger and `VODA_EVENT_ERROR`; it does not change the top-level result. Attaching a handler during the same microtask checkpoint suppresses the diagnostic.

## Checking changes

From the repository root, using the Linux Clang Release build:

```
build=obj/linux/clang/Release
ctest --test-dir "$build" -R '^tests_(core_js|voda_js|async_js)$' --output-on-failure
"$build/src/libs/core_js/bench_core_js/bench_core_js" --benchmark_filter=BM_native_promise_batch
"$build/src/libs/voda_js/bench_voda_js/bench_voda_js" --benchmark_filter='BM_cached_task_source_bytes|BM_process_long_line'
"$build/src/apps/voda/voda" src/apps/voda/tests/stress/async_transfers.test.voda
```

The promise benchmark compares callback and future completion at equal batch sizes. The cached-task benchmark includes one initial compile and 32 starts; the pipe benchmark checks delivery of one long line. Compare the same sizes and wall-time medians on an idle machine. The installed `tests/run.sh --stress` also runs the cross-thread string/buffer and queued UTF-8 pipe workloads.

On Linux, use the `clang-asan` (AddressSanitizer/UBSan) and `clang-tsan` (ThreadSanitizer) CMake presets. Both use Release optimization and enable the sanitizer hooks for Boost.Context stack switches. For `clang-asan`, use `ASAN_OPTIONS=detect_leaks=1:log_path=/tmp/voda-asan` and `UBSAN_OPTIONS=halt_on_error=1` when running the suites. The `clang-asan` test preset and `tests/run.sh` put `detect_stack_use_after_return=0` in front of `ASAN_OPTIONS`: with use-after-return detection every coroutine gets its own fake stack frames, and a coroutine torn down without returning never frees them. Set it in `ASAN_OPTIONS` when running `voda` under ASan directly. Routing sanitizer messages to their own file keeps Boost.Context's stack-switch warning out of tests that check the application's stderr byte for byte.

## Examples

| Script | Shows |
|---|---|
| [await.voda](voda_js/await.voda) | top-level await, timers, Promise.all, try/catch |


# API: global

always-loaded globals

The `console` global, Node.js-compatible timers, URL, URLPattern, text encoding, and Base64 APIs.

## console

| API | Behavior |
|---|---|
| `log`, `info`, `debug` | write a line to stdout, or to the host as an event (`voda_options.console_events`) |
| `warn`, `error` | write a line to stderr, or to the host as an event |
| `log("%s %d %j %%", ...)` | printf placeholders: string, integer, JSON, literal percent |
| `assert(condition, message)` | prints only when the condition is false |
| `count(label)`, `countReset(label)` | per-label counter |
| `group(label)`, `groupCollapsed(label)`, `groupEnd()` | indented groups; the first two do the same |
| `table(value)` | tabular output |
| `time(label)`, `timeLog(label)`, `timeEnd(label)` | measure a block; `timeLog()` prints the time so far |
| `profile`, `profileEnd`, `timeStamp` | do nothing |
| `dir(value)` | inspect a value |

A method never throws. It works without its object too, as in `const {log} = console` or `promise.catch(console.error)`, and a script can replace it.

## timers

| API | Behavior |
|---|---|
| `setTimeout(cb, ms, ...args)` | returns a `Timeout`; extra arguments are passed to `cb` |
| `clearTimeout(timeout)` | cancel |
| `setInterval(cb, ms, ...args)`, `clearInterval(interval)` | repeat / cancel |
| `setImmediate(cb, ...args)`, `clearImmediate(immediate)` | run after the current job |
| `.refresh()`, `.unref()` | restart the timer / do not keep the loop alive |
| `Symbol.dispose` | works with `using` |

### timers/promises

Import the following functions from `timers/promises` or `node:timers/promises`, or use the module's default export. They are also available as `timers.promises` from `timers` and `node:timers`.

| API | Behavior |
|---|---|
| `setTimeout([delay[, value[, options]]])` | Resolves with `value` after the delay. |
| `setImmediate([value[, options]])` | Resolves with `value` on the next I/O turn. |
| `setInterval([delay[, value[, options]]])` | Returns a native async iterator. The first `next()` starts the interval. Ticks are buffered while the consumer is busy, and a promised `value` is awaited for each tick. |
| `scheduler.wait([delay[, options]])`, `scheduler.yield()` | Wait like `setTimeout` and `setImmediate`, respectively, with an `undefined` result. |

Delays are in milliseconds. A missing delay or one outside 1 to 2,147,483,647 milliseconds (including `NaN`) uses 1 millisecond. The default `value` is `undefined`.

Options are `{ref: true, signal: undefined}` by default. With `ref: false`, the timer can fire while the script is running but does not keep it running. A signal must provide a boolean `aborted` and `addEventListener` and `removeEventListener` methods. Aborting cancels the timer and rejects with an `AbortError` with code `ABORT_ERR` and `cause` set to the signal's optional `reason`. Invalid options reject with a `TypeError` with code `ERR_INVALID_ARG_TYPE`. For intervals, validation and errors are delivered through `next()`.

Interval requests (`next()`, `return([value])`, and `throw(reason)`) run in call order. Breaking a `for await` loop, calling `return()`, or disposing with `await using` clears the interval. The iterator supports `Symbol.asyncIterator` and `Symbol.asyncDispose`.

## queueMicrotask

| API | Behavior |
|---|---|
| `queueMicrotask(callback)` | Run `callback` as a promise job: after the current code, in FIFO order with `Promise` reactions and `post()`. No arguments are passed, `this` is `undefined`, and the return value is ignored. Returns `undefined`; a non-function throws `TypeError`. |

A callback that throws is an uncaught exception: the script fails with it and the jobs queued behind it do not run, unless a handler of the global `error` event cancels it. Timers and I/O run after the microtask queue is empty.

## structuredClone

| API | Behavior |
|---|---|
| `structuredClone(value[, options])` | Deep copy of `value`. Cycles and repeated references keep their identity; own enumerable string-keyed properties are copied as data properties. Supports primitives, plain objects and arrays (holes preserved), `Date`, `RegExp`, `Map`, `Set`, `Error` and `DOMException` (name, message and stack), boxed primitives, `ArrayBuffer` (including resizable), typed arrays and `DataView`. |
| voda objects | Buffers, packets and samples (`media.plugin` and other plugins) are kept by reference: the clone is a new object for the same native object, one per native object however many JS objects hold it. A writable one throws unless it is in `options.transfer`. A connection (`voda:net`) has one owner and always throws, transferred or not; send it to a task instead. |
| `options.transfer` | An iterable of `ArrayBuffer`s and voda objects to transfer instead of copy, applied only after the clone succeeds: each buffer is detached, and each voda object is taken out of its JS object, whose members then throw a `TypeError`. What is listed but not in the value is given up all the same. A failed clone leaves everything listed as it was. |

Functions, symbols, promises, weak collections, proxies, `SharedArrayBuffer` and native handles are not serializable and throw a `DOMException` named `DataCloneError`. A graph nested deeper than 1000 objects is rejected with the same error. `options` must be an object or `null`; `options.transfer` must be iterable; an object listed twice, or one that is neither an `ArrayBuffer` nor a voda object, throws a `DataCloneError`.

## DOMException

The error of the web standards: `atob`, `btoa`, `structuredClone`, messages of tasks and Web Crypto throw it. Its `name` says what went wrong. It is an `Error`, with a `stack`.

| API | Behavior |
|---|---|
| `new DOMException([message[, name]])` | Both are converted to strings. `message` is `""` and `name` is `"Error"` when missing. |
| `name`, `message` | Read-only strings. |
| `code` | The number that an old name has, such as 20 for `"AbortError"`; 0 for all others. Compare `name` in new code. |
| `DOMException.ABORT_ERR` and the other 24 constants | These numbers, on the class and on its instances. |

`structuredClone()` and messages copy it as a `DOMException`; it cannot be transferred. The `AbortError` of `node:timers/promises` is an `Error` with a `code`, as in Node.js.

## Web Crypto

`crypto`, `Crypto`, `SubtleCrypto` and `CryptoKey` are available without imports. See the Web Crypto API reference.

## Base64

`atob` and `btoa` are available on `globalThis` without imports.

| API | Behavior |
|---|---|
| `atob(data)` | Decode standard Base64 to a string with one code unit (0–255) per byte. Ignores ASCII space, tab, LF, FF, and CR, and accepts correctly formed input with omitted padding. |
| `btoa(data)` | Encode each string code unit as one byte and return padded standard Base64. The input must fit in Latin-1. |

Both functions convert the first argument to a string; omitting it or supplying a `Symbol` throws a `TypeError`. Malformed Base64 (including the URL-safe alphabet) and characters outside Latin-1 in `btoa` throw a `DOMException` named `InvalidCharacterError`.

## URL and URLSearchParams

Both constructors are available on `globalThis` without imports.

| URL API | Behavior |
|---|---|
| `new URL(input[, base])` | Parse an absolute URL or resolve a relative URL against an absolute base. Invalid input or base throws `TypeError`. |
| `URL.parse(input[, base])`, `URL.canParse(input[, base])` | Return a URL or `null`, or report whether parsing would succeed, respectively. Missing required arguments and failed string conversions still throw. |
| `href`, `toString()`, `toJSON()` | Return the serialized URL. Assign an absolute URL to `href` to replace it; invalid input throws `TypeError`. |
| `origin` | Read-only scheme, host, and optional non-default port for HTTP, HTTPS, WS, WSS, and FTP; the string `"null"` for other schemes. |
| `protocol`, `username`, `password`, `host`, `hostname`, `port`, `pathname` | Read and assign individual components. `protocol` includes the colon; `host` includes the port if present. Ports are numeric (0–65535); default ports are omitted. Invalid scheme, host, and port assignments are ignored. Credentials and ports require an applicable host; opaque paths are read-only. |
| `search`, `hash` | Read or assign the query and fragment. A leading `?` or `#` is optional on assignment. Assign `""` to remove the component; a bare delimiter can be present in `href` while the getter returns `""`. |
| `searchParams` | Read-only, same `URLSearchParams` object on every access. Changing `search` or `href` refreshes its contents; mutating it updates the URL query. |

Parsing follows the [URL Standard](https://url.spec.whatwg.org/), as in browsers: what a part cannot hold is percent-encoded (`new URL("./a b.voda", base)` works), an escape and a bare `%` stay, the hosts of `http`, `https`, `ws`, `wss`, `ftp` and `file` become ASCII (`café.example` is `xn--caf-dma.example`), `\` is a `/` in them, and `http://0x7f.1/` is `http://127.0.0.1/`. `import` and the clients of `voda:net` read URLs with the same parser, so a host that you checked is the host they connect to. There are no `blob:` URLs of objects.

| URLSearchParams API | Behavior |
|---|---|
| `new URLSearchParams([init])` | Start empty, parse a query string (ignores one leading `?`), or copy an iterable of two-item pairs or an object record. Names and values are converted to strings and lone surrogates are replaced. Malformed pairs throw `TypeError`. |
| `size`, `get(name)`, `getAll(name)` | Read the number of pairs, the first matching value (or `null`), or all matching values in order. |
| `has(name[, value])`, `delete(name[, value])` | Check for or remove matches. A supplied value filters the matches; `undefined` is equivalent to omitting it. |
| `append(name, value)`, `set(name, value)` | Append a pair, or replace the first match and remove later duplicates. `set` appends if there is no match. |
| `sort()` | Sort names by UTF-16 code units, preserving the order of duplicate names. |
| `entries()`, `keys()`, `values()`, `[Symbol.iterator]()` | Iterate the live list. The default iterator yields `[name, value]` pairs. An iterator reads the list by position on every `next()`, so it sees pairs appended after it reached the end; it inherits `%IteratorPrototype%` (iterator helpers such as `map()` work) and reports `[object URLSearchParams Iterator]`. |
| `forEach(callback[, thisArg])` | Call `callback(value, name, params)` for each pair, with the supplied `thisArg`. |
| `toString()` | Serialize as a form-encoded query, without `?`. Spaces encode as `+`; malformed escapes are treated as literal text on input and malformed UTF-8 is replaced. |

Missing required arguments, a receiver that is not a `URL` or `URLSearchParams`, a `Symbol` argument, a non-iterable `[Symbol.iterator]`, and non-callable callbacks throw `TypeError`. An exception thrown by a `toString()`, a getter or an iterator of an argument propagates unchanged, and a failing sequence conversion closes the iterators it opened. Sorting or changing the params of a URL can change its query's encoding, for example from `%20` to `+`.

Both classes are native and follow Web IDL: `URL.length` is 1, `URLSearchParams.length` is 0, calling either without `new` throws, both can be subclassed with `extends`, and `Object.prototype.toString()` reports `[object URL]` and `[object URLSearchParams]`. `URL.parse()` always returns a plain `URL`. A URL and its `searchParams` keep each other alive and are collected together.

## URLPattern

Matches URLs, for example to find the route of a request. A pattern has eight parts: `protocol`, `username`, `password`, `hostname`, `port`, `pathname`, `search` and `hash`. A part that you leave out matches everything.

| Text in a part | Matches |
|---|---|
| `/books/:id` | One piece up to the next `/` (in a `hostname` up to the next `.`), as the group `id`. |
| `*` | Everything, as a group with a number: `0`, `1`, … |
| `:page(\d+)`, `(\d+)` | A regular expression, with the flag `v`. |
| `{/old}?`, `:id?`, `:path+`, `:path*` | Optional, one or more, any number. Braces make a group without a name. |

| API | Behavior |
|---|---|
| `new URLPattern({pathname, hostname, …, baseURL}[, options])` | A pattern from its parts. |
| `new URLPattern(text[, baseURL][, options])` | A pattern from a whole URL. A relative one needs `baseURL`. |
| `options.ignoreCase` | `true` matches `/A` with `/a`. |
| `test(input[, baseURL])` | `true` if the input matches. The input is a URL, or an object with parts. A text that is not a URL does not match. |
| `exec(input[, baseURL])` | `null`, or an object with `inputs` and, for every part, `{input, groups}`. A group that was left out is `undefined`. The groups are text of a URL: decode them with `decodeURIComponent()`. |
| `protocol` … `hash`, `hasRegExpGroups` | The parts of the pattern, and if one has a regular expression. |

A pattern that is not valid, and an object with a second `baseURL`, throw a `TypeError`. A pattern is compiled once, so keep it. A regular expression from somebody else can take very long, as with `RegExp`.

## TextEncoder and TextDecoder

Both are available on `globalThis` without imports. The encoder writes UTF-8. The decoder reads UTF-8, UTF-16 and windows-1252. `TextEncoderStream` and `TextDecoderStream` do the same in a pipe.

| API | Behavior |
|---|---|
| `new TextEncoder()`, `encoder.encoding` | Create a UTF-8 encoder; the read-only encoding is `"utf-8"`. |
| `encoder.encode([input])` | Convert the input to a string and return UTF-8 bytes in a new `Uint8Array`. Missing or `undefined` input is the empty string. Lone surrogates encode as `U+FFFD`. |
| `encoder.encodeInto(input, destination)` | Write complete characters into a writable `Uint8Array`. Returns `{read, written}` in UTF-16 code units read and bytes written. A detached or out-of-bounds destination has no capacity. A non-`Uint8Array` or immutable destination throws `TypeError`. |
| `new TextDecoder([label[, options]])` | Accepts the labels of the Encoding Standard for `utf-8` (default), `utf-16le` (also `utf-16`), `utf-16be` and `windows-1252` (also `latin1`, `ascii` and `iso-8859-1`), ignoring ASCII case and surrounding ASCII whitespace. The other legacy encodings throw `RangeError`. |
| `decoder.encoding`, `decoder.fatal`, `decoder.ignoreBOM` | Read-only encoding and options. `fatal: true` throws `TypeError` on malformed data instead of replacing it with `U+FFFD`. `ignoreBOM: true` returns the initial BOM as text rather than stripping it. Both flags default to `false`. |
| `decoder.decode([input[, options]])` | Read an `ArrayBuffer`, `SharedArrayBuffer`, typed array, or `DataView`. Missing, `undefined`, detached, and out-of-bounds input supply no bytes. Other input types throw `TypeError`. Use `{stream: true}` to retain an incomplete character across calls; call `decode()` to flush and reset. |

String arguments follow JavaScript string coercion. Decoder options must be objects, `null`, or `undefined`; other values throw `TypeError`.

## Examples

| Script | Shows |
|---|---|
| [console.voda](global/console.voda) | levels, printf placeholders, assert, count, group, table, time, dir |
| [timers.voda](global/timers.voda) | setTimeout/setInterval/setImmediate, unref, `using`, timers/promises |
| [microtask.voda](global/microtask.voda) | microtask ordering with promises and timers |
| [structured_clone.voda](global/structured_clone.voda) | graph copy, built-ins, buffer transfer and errors |
| [structured_clone_objects.voda](global/structured_clone_objects.voda) | voda objects by reference, transferred, and the connection refusal |
| [dom_exception.voda](global/dom_exception.voda) | tell errors apart by name, and raise one |
| [base64.voda](global/base64.voda) | encode bytes and decode a Base64 string |
| [url.voda](global/url.voda) | relative resolution and live query parameter edits |
| [url_pattern.voda](global/url_pattern.voda) | the routes of a server with `URLPattern` |
| [text_encoding.voda](global/text_encoding.voda) | UTF-8 encoding into a buffer and decoding a stream |


# API: utils

import … from `"voda:utils"`

Loaded on first import. It provides the `logger` and `stopwatch` classes and the cooperative `sleep` functions.

## logger

An spdlog-backed logger. Each instance carries its own level and pattern.

| API | Behavior |
|---|---|
| `new logger([name])` | create a stdout logger with an optional name. The initial level comes from the runtime; instances with the same name have independent settings |
| `.level` | threshold; compare with `log.levels.info` |
| `.levels` | `trace=0`, `debug=1`, `info=2`, `warn=3`, `err=4`, `critical=5`, `off=6` |
| `trace`, `debug`, `info`, `warn`, `error`, `critical` | level methods; arguments are joined with spaces |
| `log`, `dbg`, `warning`, `err`, `fail`, `fatal`, `panic` | aliases for the level methods |
| `.pattern` | spdlog pattern string |
| `.flush()` | flush the sinks |

`levels` is an instance property: use `log.levels`, not `logger.levels`. A `critical` message also dumps a C++ stack trace.

## stopwatch

| API | Behavior |
|---|---|
| `new stopwatch()` | starts immediately |
| `.h`, `.hours` | elapsed hours |
| `.m`, `.minutes` | elapsed minutes |
| `.s`, `.seconds` | elapsed seconds |
| `.ms`, `.milliseconds` | elapsed milliseconds |
| `.us`, `.microseconds` | elapsed microseconds |
| `.ns`, `.nanoseconds` | elapsed nanoseconds |
| `.start` | steady-clock time point of the last start |
| `.reset()` | restart from now |

## sleep

Suspend the script's coroutine. Other scripts on the same thread keep running; the thread is not blocked. Durations are numbers; fractional values are allowed. Zero, negative and `NaN` durations return immediately. A stop request ends the sleep at once. In the default function of a `coro` it pauses only that run.

| API | Behavior |
|---|---|
| `sleep_ns(ns)`, `sleep_nanoseconds(ns)` | sleep for `ns` nanoseconds |
| `sleep_us(us)`, `sleep_microseconds(us)` | sleep for `us` microseconds |
| `sleep_ms(ms)`, `sleep_milliseconds(ms)` | sleep for `ms` milliseconds |
| `sleep_s(s)`, `sleep_seconds(s)` | sleep for `s` seconds |
| `sleep_m(m)`, `sleep_minutes(m)` | sleep for `m` minutes |
| `sleep_h(h)`, `sleep_hours(h)` | sleep for `h` hours |
| `sleep(ms)` | the same as `sleep_milliseconds(ms)` |
| `sleepAsync(ms)` | the Async form of `sleep(ms)`: returns a Promise resolved with `undefined` after `ms` milliseconds, and the script goes on meanwhile. A stop request rejects it at once. A wrong argument type throws |

The sleep is cooperative: the calling script pauses, the other scripts of the thread run. Use it for delays inside a script; `setTimeout()` is the callback form.

## Examples

| Script | Shows |
|---|---|
| [logger.voda](utils/logger.voda) | default and named loggers, levels, aliases, pattern, flush |
| [stopwatch.voda](utils/stopwatch.voda) | durations in h/m/s/ms/us/ns, reset, start |
| [sleep.voda](utils/sleep.voda) | coroutine sleeps in ns/us/ms/s/minutes/hours, zero and negative durations |


# API: async

import … from `"voda:async"`

Child processes with line-oriented output, scripts on shared or dedicated workers that talk to their parent with messages, scripts that run inside the calling one, named in-process sources and sinks, and a precise timer.

## process

| API | Behavior |
|---|---|
| `new process(file[, args[, options]])` | prepare a child process. A NUL character in the file, an argument, `cwd` or `env`, or an `=` in the name of a variable, is an error |
| `options.cwd`, `options.env` | working directory and environment |
| `options.input` | initial stdin data |
| `options.stdin` | `"close"` or `"pipe"` |
| `options.lines` | `true` (the default) delivers complete lines, without their line ends; `false` delivers chunks as they come |
| `options.timeout` | kill the child after this many milliseconds |
| `onmessage(text, stream)` | output; `stream` is `"stdout"` or `"stderr"`. A child that writes faster than the script takes it waits: at most about 1 MiB is kept |
| `oninput(output)` | new stdout text. Return a string or buffer to write, `null` to close stdin, or `undefined` for no reply. |
| `onerror(error)` | process error |
| `onexit(code, signal)` | child exited |
| `wait()` | start the child if it is not running yet and suspend only this script until it exits; returns the exit code |
| `waitAsync()` | the same as a Promise of the exit code; the script goes on meanwhile. Every call waits for the same child; after the exit it resolves with the exit code at once |
| `write(data)`, `end()` | write or close stdin |
| `interrupt()`, `request_exit()`, `terminate()` | send a signal |
| `pid`, `running`, `exit_code`, `signal`, `timed_out`, `file` | state |

A child killed by signal N reports exit code `128 + N` on POSIX systems. On Windows `interrupt()` sends `CTRL_C_EVENT` to the child's console group and `request_exit()` posts `WM_CLOSE` to its windows; a headless console child need not react to either. `terminate()` is the portable forced stop and reports exit code `260` there.

Both streams deliver UTF-8 text. With `lines:false`, chunk boundaries are unspecified, but a valid character is never split. In line mode, CRLF is normalized and a final unterminated line is delivered at EOF. `oninput` receives stdout chunks even in line mode. `end()` drains queued writes before closing stdin; a child that has already exited need not consume them.

`wait()` suspends only the calling script. If its parent task requests a stop during that wait, the runtime terminates and reaps the subprocess and the instance rejects with `Script stopped`.

Several coroutines can `wait()` for the same process; each gets the exit code.

A call to `wait()` from the process's own callback, while one of its callbacks is suspended, or from a property getter during startup throws, because the child cannot be waited on reentrantly. A throwing argument or environment value also rejects process construction, before starting a child. A child that cannot start calls `onerror` and rejects every `waitAsync()` with the error. `waitAsync()` rejects and `wait()` throws with the original JS value if a running child's callback fails.

## task and thread

`import {task, thread} from "voda:async"`

Each run is an *instance*: it has its own runtime, globals, modules and coroutine. A `task` runs its instances on shared pool workers. A `thread` reserves a dedicated OS worker per active instance, including simultaneous runs of the same `thread` object. Neither constructor starts an instance. Scripts wait for each other only with `await`: every call that waits for another script — a result or a reply — has only its Async form. A script parked in a sync wait could not answer the script it waits for, and the two would wait for each other forever.

| API | Behavior |
|---|---|
| `new task(file[, {concurrency, options}])` | prepare a script for the shared pool. `concurrency` is a positive safe integer; additional instances wait in order. Omit it for no per-task limit. `options` overrides the startup settings |
| `new thread(file[, {options}])` | prepare a script for dedicated workers. `concurrency` is an error; each run starts without queuing. See worker lifetime |
| `start([args[, {transfer}]])` | start an instance; returns its `instance` object at once. `args` are sent as a message (see What a message carries); args that cannot be sent throw a `DataCloneError` and nothing starts |
| `runAsync([args[, {transfer}]])` | `start()` then `waitAsync()`: a Promise of the instance's result |
| `onmessage = (message, from) => reply` | an instance's `parent.post()` or `parent.sendAsync()`; `from` is its `instance` object. What it returns (a promise is awaited) is the reply to a send, what it throws rejects that send. Up to 1024 messages wait until it is set; then `parent.post()` and `parent.sendAsync()` throw `queue full` |
| `stop()` / `stopAsync()` | stop every running and queued instance; returns once they have ended and are freed. `stop()` suspends only this script |
| `[Symbol.dispose]` / `[Symbol.asyncDispose]` | `stop()` / `stopAsync()`: `using t = new task(f)` stops its instances at the end of the block |
| `instances` | the running and queued `instance` objects |
| `running`, `queued`, `file` | instance counts and the resolved script path. `thread.queued` is always `0`. `running` includes server handler instances; `instances` lists direct starts |

`file` is a string or a `voda:fs` path. A relative file is resolved in the launching script's folder. When an extension is missing, the runtime checks the name as given, then `.voda`, `.js` and `.mjs`. Construction throws for a missing file or invalid options. A load or script error rejects the instance's result. If the OS will not start a dedicated worker, `start()` throws and `runAsync()` rejects.

### Startup options

Instances inherit the settings of the script that creates their launcher. Pass an `options` object to override individual settings for every run of that launcher. Options are read at construction and shown in the child as `script.options`. `start()`'s argument still goes to the default function.

```
const dev = new task("worker.js", {concurrency: 2, options: {is_cached: false}});
const service = new thread("worker.js", {options: {...script.options, is_cached: false}});
await service.runAsync({n: 10});
```

| Field | Behavior |
|---|---|
| `is_cached` | Boolean. `false` reads and compiles the entry script and its JS imports again on each run, without changing the shared caches. Native plugins keep their usual lifetime |
| `stackSize` | Coroutine stack in bytes. Use a safe integer of at least 64 KiB, or `0` for the build default. A `task` instance inherits the stack of the script that creates the launcher; a `thread` instance gets at least twice the default (16 MiB, 32 MiB in Debug builds), and `0` asks a `thread` for that. Stack pages are committed only when used: a larger stack does not slow a start down, it only lets JS recurse deeper |
| `data` | The folder for the script's files. An existing directory; it turns the folder limits on. Without limits it is the system's temp folder |
| `shared` | A folder the script can only read; it turns the folder limits on as well |
| `limited` | Boolean. `true` turns the folder limits on without a folder: no files at all. A limited script cannot use `false` for its children, and `false` with `data` or `shared` throws |
| `allow_plugins`, `ban_plugins` | Arrays of plugin names, see allowed and banned plugins |
| `app`, `allow_signers` | The signed app that has the script, and an array: whose apps the script may open |
| `libs`, `exec` | Existing directories with libraries and binaries, as UTF-8 strings. A relative folder starts in the current folder of the process; with limits it starts in the same folder of the parent and must be in its `libs` or `exec` |
| `name`, `file`, `path` | Accepted as strings in a copied options object. The instance gets these values from its actual entry file |

Unknown own enumerable option keys and invalid field values throw. Omit a field or use `undefined` to inherit it. Host events, signal handling and the host's default-function arguments belong to the root script.

### Folder limits

A script with a `data` or `shared` option reaches only its own folders. So one server can run the same scripts for many users, and a bad file name — `../..`, an absolute path, a link — cannot lead to another user's files.

```
const page = new coro("page.js", {options: {data: `/srv/users/${user}`, shared: "/srv/public"}});
```

| Folder | With limits |
|---|---|
| `data` | read and write. Relative file names start here. The folder itself cannot be removed or renamed |
| `shared` | read only: templates, static files, fonts, models |
| code | the folder of the main script, `libs` and `exec`: scripts are imported and started from here, plugins only from `libs` and `exec`. They cannot be read or written as files |
| everything else | refused: `"…" is outside the folders of this script` |

- **Children** (`coro`, `task`, `thread`, `script.compile()`) inherit the limits. Their `data` and `shared` start in the parent's folder and must stay in it, at every level.
- **Folders must be apart:** `data` may not contain, or be in, `shared` or a code folder, and `shared` may not contain a code folder. The constructor throws.
- **The caller counts.** The limits are those of the script that makes the call. A connection that a server passes to a `coro` sends only files the `coro` may read. A bound function called directly by the engine, as in `promise.then(fs.exists)`, has no calling script and is refused; use `promise.then(name => fs.exists(name))`.
- **Links** are followed when their target is inside. A limited script cannot create links.
- **Not available:** `process`, because another program does not know the limits, and `script.env()`, because the environment often holds secrets.
- **Plugins** check their file names too, see their own pages.

The command line has `voda --confine <data> [--shared <folder>] script.voda`. In a host program limits are on unless it sets `voda_options.unlimited`.

The limits protect trusted scripts from bad names. They are not a sandbox for hostile code: a `coro` shares its engine with the caller, a plugin is native code, and memory, disk space, CPU and network are not limited. Take the user's name from the login: voda cannot tell that a valid folder is the wrong user's. On Linux a file that `voda:fs` or `sendFile()` opens is safe from a link that another program swaps in after the check. Other calls and systems, and the plugins, have a short gap there.

### Allowed and banned plugins

```
const page = new coro("page.js", {options: {allow_plugins: ["sqlite", "media"]}});
const other = new task("work.js", {options: {ban_plugins: ["FFmpeg"]}});
```

`allow_plugins` names the only plugins a script may import; an empty array allows none. `ban_plugins` names plugins it may not import, and wins over `allow_plugins`. `"sqlite"` and `"sqlite.plugin"` are the same name, and case does not matter. An import that is not allowed throws `this script may not import …`, also when another script has loaded the plugin already.

Children inherit both lists. Only the main script can change them for its children: a child can allow only what the main script may import, and its bans are added. A `coro`, `task` or `thread` passes its lists on as they are; other lists throw. The lists work with and without folder limits; without limits a script that can copy files could load a plugin under another name. The command line has `--allow-plugins sqlite,media` and `--ban-plugins FFmpeg`.

### instance - one run

| API | Behavior |
|---|---|
| `post(message[, {transfer}])` | to the instance's `parent.onmessage`, in order; does not wait. It throws `queue full` while 1024 messages wait because the instance has no `parent.onmessage` |
| `sendAsync(message[, {transfer}])` | the same; a Promise of the reply — what `parent.onmessage` returns — rejected with what it throws, or when the instance ends before it replied |
| `waitAsync()` | a Promise of the instance's result (below), rejected with its error; it can be awaited again after the end |
| `stop()` / `stopAsync()` | interrupt its JS at once, also in an endless loop (uncatchable: `finally` blocks do not run), and return once it has ended; its `waitAsync()` rejects with `"stopped"`. Stopping an ended instance does nothing |
| `close()` | no more messages from this side: a listening instance (`parent.onmessage` set) ends once it is idle. Does not wait — `close()` then `await waitAsync()` |
| `[Symbol.dispose]` / `[Symbol.asyncDispose]` | `stop()` / `stopAsync()`: `using one = t.start(a)` |
| `id`, `state` | `state`: `"queued"`, `"running"`, `"ended"`, `"failed"`, `"stopped"`; `id` is for logs |

### Inside an instance

```
export default async function (args) {        // start()'s args
    parent.post({progress: 50});
    const digits = await parent.sendAsync({precision: true});
    parent.onmessage = (msg) => reply;         // the instance's post() / sendAsync()
    return compute(args, digits);               // the result
}
```

| Global | Behavior |
|---|---|
| `parent.post(message[, {transfer}])` | to the task's `onmessage`; does not wait. It throws `queue full` while 1024 messages wait because the task has no `onmessage` |
| `parent.sendAsync(message[, {transfer}])` | the same; a Promise of the reply of the task's `onmessage`, rejected with what it throws or when it has none |
| `parent.onmessage = (message) => reply` | the instance's `post()` and `sendAsync()`. While it is a function the instance keeps listening until its parent calls `close()`; set it to `null` to stop listening |
| `parent` | the message link to the script that started this instance. In a main script it is the host program when the script was started with `voda_create()` (see the C API), and `null` otherwise (`voda_eval()`, a script on the `voda` command line; there an app has a `parent` that takes no messages). A server's handler instance (`server.start(taskOrThread)`) reaches its launcher's `onmessage` without an instance object as the second argument |

### The result

| The instance has | Result |
|---|---|
| `export default function (args)` | what it returns (a promise is awaited), called with `start()`'s `args`. It is sent once the instance has ended, so an object it returned shows what the instance changed in it afterwards |
| `export default value` | the value, once the top level (with top-level `await`) has finished |
| no default export | `undefined` |
| an uncaught error or rejection, or a stop | `waitAsync()` / `runAsync()` reject with it; `state` is `"failed"` or `"stopped"` |

An instance ends once its result is settled, nothing it started is pending (timers, I/O, sends, its own tasks) and it can receive nothing more: it has no `parent.onmessage`, or its parent called `close()`, or its parent's own work is done. Ending, it stops and joins its own tasks' instances: ownership is a tree, and every owner joins what it owns. The result crosses back as a message.

## coro

`import {coro, coroutine} from "voda:async"` — two names of one class

A `coro` runs a script file inside the calling script: on the same thread and engine, but with globals, modules and options of its own, and a stack for each run. It is loaded once and can run many times, for a small part of the price of a new task. Its script can be the one of a task: the default function and `parent` work the same way.

```
using page = new coro("page.js", {options: {data: "users/ada"}});
await page.loadAsync();                         // optional
const res = await page.runAsync(conn, request); // the default function
page.onmessage = (msg, from) => reply;          // parent.post() / parent.sendAsync()
page.post(msg);                                 // to parent.onmessage
const answer = await page.sendAsync(msg);
```

| API | Behavior |
|---|---|
| `new coro(file[, {options}])` | checks the arguments and finds the file as `new task()` does; nothing is loaded. `options` overrides the startup settings, except `stackSize`: the stacks of its runs have a fixed size |
| `loadAsync()` | loads the script and runs its top level, with top-level `await`; a Promise of `undefined`, rejected when it does not load. The first run or message does the same |
| `runAsync(...args)` | calls the default function with all arguments; a Promise of what it returns, rejected with what it throws. A default export that is not a function is the result itself. The run starts after the call has returned. Runs can overlap; those before the script is loaded wait for it. Rejected with `too many runs wait` when 10000 runs of the calling script (500 on 32-bit systems) already pause in a bare call |
| `post(message)` | to the script's `parent.onmessage`, in order; does not wait. An error it throws there is an uncaught error of the calling script |
| `sendAsync(message)` | the same; a Promise of the reply. A message waits until the script sets `parent.onmessage`; at most 1024 can wait, then the call throws |
| `onmessage = (message, from) => reply` | the script's `parent.post()` and `parent.sendAsync()`; `from` is the coro. `null` when it is not set |
| `close()`, `[Symbol.dispose]` | ends the coro without waiting. New calls fail. Runs and messages already on their way finish first, then its timers, tasks and other work stop and its memory is freed. A message that nobody listens for is rejected. Coros that it opened are closed too |
| `file` | the resolved script path |

| | task, thread | coro |
|---|---|---|
| Runs on | a thread of the pool, or its own | the caller's thread, each run on a stack of its own: a waiting call such as `sleep()` or `read()` pauses only its run, a loop stops the caller too |
| Globals and modules | new for every run | stay from run to run |
| Arguments, results, messages | copied or moved | passed as they are: functions, connections and class instances too. `transfer` is ignored |
| Errors | as a copy | the thrown value itself. An uncaught error ends the calling script |
| Stopping it | `stop()` | only with the calling script |

### Runs that wait

The default function can use the bare form of a waiting call, without `await`. It pauses only this run: the caller and the other runs go on. So a handler that serves one request at a time in its code serves many at once:

```
// handler.js - a run for each request
import {sleep} from "voda:utils";

export default function (stream) {
    const {path} = stream.readMessage();    // pauses only this run
    if (path === "/slow") sleep(1000);      // so does this
    stream.respond(200, {path});
}
```

- **Use bare calls or `await` in a function, not both.** After an `await` the function no longer runs on its own stack, and a bare call there holds up the whole script. The same holds for the top level of the script, for `onmessage` and for the callbacks of timers and promises.
- The file calls of `voda:fs` hold up the whole script, also in a run.
- Runs switch only at waiting calls, never in ordinary code. The runs of one coro share its globals, and those can change while a run waits: store the result of a call before you use it, `sum += read()` reads `sum` before the wait.
- A stack has 1 MB (2 MB in Debug builds, a quarter of that on Windows), half of it for JS. Endless recursion ends the run with an error.

- Close a coro that is no longer needed. Until then it stays in memory with everything it started, also when no variable refers to it. The end of the script closes the rest, but a timer or server of an open coro keeps the script running, like its own.
- A class of a coro is not the caller's: `[] instanceof Array` is `false` for an array of the other side. Use `Array.isArray()` and the like.
- A function kept from a closed coro still runs, but calls of the voda API in it throw. Work the script left unfinished outside of a run does not go on.
- A coro separates scripts of one application. It is no sandbox for hostile code: an object passed in leads back to the globals of the caller.

## source and sink

`import {source, sink} from "voda:async"`

A `source` publishes one value to every started `sink` with the same name in this process. It is the generic form of a media source: there are no audio, video or event channels, only `post(value)`, so a message can carry an `id`, a sample, a buffer, or anything else in one structured clone.

```
const out = new source("frames");
out.post({id: "camera-1", sample: frame});   // fire and forget

const input = new sink("frames");
input.onmessage = (message) => {
    if (message.id === "camera-1") use(message.sample);
};
input.start();                               // keeps this script alive
// ...
input.stop();                                // lets it end
```

| API | Behavior |
|---|---|
| `new source(name)` | A named source. `name` is a non-empty string; the same name reaches every sink in this process. |
| `source.post(value)` | Pack `value` once and enqueue it for every started sink with the name. Returns `undefined`; does not wait for any callback. A value that cannot be sent throws a `DataCloneError` before anything is enqueued. With no sink it still validates the value and keeps no history. |
| `new sink(name)` | A receiver for the name. Requires a script running on a voda instance. |
| `sink.onmessage = (value) => {}` | The callback, on this sink's script and thread. It receives the unpacked value; assigning a non-function clears it. A sink with no callback accepts messages and drops them, counted in `dropped`. |
| `sink.start()` | Subscribe and keep this script alive. Idempotent. A started sink keeps the script alive until `stop()` or until the instance is stopped; a parent's `close()` does not stop it. |
| `sink.stop()` | Unsubscribe, discard the queued messages and release the script. Idempotent. A callback already running finishes. |
| `sink[Symbol.dispose]()` | `stop()`, for `using input = new sink(name)`. |
| `sink.started` | `true` between `start()` and `stop()`. |
| `sink.dropped` | Messages this sink did not deliver: no callback, a full queue, or queued messages discarded by `stop()`. |

Delivery is asynchronous and happens on the receiving script's coroutine, so a sink in the same script still runs its callback after the current JS turn yields. Each sink has its own FIFO queue of at most 16 messages and 64 MiB of accounted binary data; when either is full the newest message is dropped and counted. A slow or `await`-ing `onmessage` therefore cannot grow memory without bound. Messages from one `post()` reach a sink in call order; concurrent sources may interleave differently at different sinks. A callback that throws is an uncaught error of its script, like a task `onmessage`; a returned promise is ignored.

The value is a structured clone, as in What a message carries: plain objects, arrays, typed arrays and `ArrayBuffer`s arrive as independent copies per sink; read-only voda buffers, packets and samples arrive by reference. A broadcast has many receivers, so there is no `{transfer}` list and a writable voda buffer or sample is a `DataCloneError`. A source and its sinks are in one process: names are process-global, including main scripts that run at the same time (`voda_run()` on several threads), and do not cross a child process. A sink receives only what is posted while it is started.

## timer

`import {timer} from "voda:async"`

Calls a function at a fixed period.

```
const t = new timer(({count, time}) => {
    draw(count);
    return count < 600;                      // false ends the timer
});
t.start(1000 / 60);
```

| API | Behavior |
|---|---|
| `new timer(callback)` | A timer that is not started. A `callback` that is not a function throws a `TypeError`. Requires a script running on a voda instance. |
| `callback(event)` | One tick. It ends the timer when it returns `false`; any other value, also a promise, goes on. `event` is `{type: "timer", id, time, count}`: `time` is the microseconds since `start()`, `count` the number of the tick, from 1. |
| `start(ms)` | Tick every `ms` milliseconds, the first time after `ms`. Fractions are exact: `1000 / 60`. Starts over with `count` 0 when the timer is started already; works again after `stop()`. Not a number: `TypeError`. Outside 0 to 2147483647: `RangeError`. With 0 it ticks as often as the script's event loop turns. |
| `stop()`, `[Symbol.dispose]()` | No more ticks, also when one is already due. Idempotent. |
| `id` | The number of the timer, unique in the process. |
| `count` | The ticks since `start()`. |
| `started` | `true` from `start()` until `stop()` or `false` from the callback. |

Tick *n* is due at `start + n × ms` and never comes early. A late tick or a slow callback does not move the ones that follow, so the timer does not drift, which `setInterval()` does. Ticks that are late by up to 100 ms, or one period if that is longer, run one after another to catch up; a timer further behind skips the missed ticks and goes on at the next time that is due. Skipped ticks are not in `count`; compare `time` to find them.

A CPU core that sleeps between ticks can need up to half a millisecond to wake up. To be on time, the timer ends its sleep shortly before a tick and polls the event loop for the rest, while other work of the thread goes on. Each timer learns how long it has to poll: about nothing when the core wakes fast (short periods, a busy machine), up to 0.6 ms (at most 1/8 of the period) when it sleeps deeply. That costs about 2% of one core, also at 60 ticks a second. `timer_benchmark.voda` in the tests measures how late ticks are on your machine.

The callback runs on the script's coroutine, so a tick waits for JS that is running, and ticks never overlap. A started timer keeps the script alive, and itself even without a reference. A callback that throws is an uncaught error of its script; a promise it returns that rejects is an unhandled rejection, as anywhere else.

### Pool threads

Shared script workers are limited to one per CPU core by default (`VODA_POOL_THREADS` changes the limit). A watchdog checks them every five seconds and joins workers that were empty on the preceding check too. On each check every worker, and the root's thread, also gives the memory its allocator no longer uses back to the system, so a server's memory shrinks again after a load peak.

Dedicated workers are outside that limit and don't run shared tasks or blocking jobs. After an instance ends, its worker is immediately available to another `thread` run; a server connection keeps its reservation until its native transport is gone. The watchdog joins dedicated workers at the first check after ten continuous idle seconds. An idle worker's JavaScript state is already gone: each run starts fresh. The last root to exit stops and joins the whole pool.

### What a message carries

Task arguments, `post()` and `sendAsync()` messages and their replies are structured clones, as `structuredClone()` makes them, that also carry voda objects. One message can hold any number of buffers and samples next to plain data:

```
workers.start({frames, request: {method, path}, body});
export default function ({frames, request, body}) { … }
```

| Value | Arrives as |
|---|---|
| `undefined`, `null`, booleans, numbers (`-0`, `NaN`), strings | the same |
| BigInt | the same, within the signed 64-bit range; a larger one is a `DataCloneError` |
| arrays, plain objects | new ones with the same own enumerable properties, in order; holes arrive as `undefined`, class instances as plain objects. An array with more than 65536 holes is a `DataCloneError` |
| `Map`, `Set`, `Date`, `RegExp` | new ones with the same contents |
| `Error` and its native subclasses | the same class with `message` and `stack`; other names arrive as `Error` |
| `ArrayBuffer`, typed arrays, `DataView` | copies; views of one buffer still share one buffer |
| `new Number(1)`, `new String("s")` … | the primitive |
| voda buffers, packets, samples | the same object, by reference — it must be read-only, or transferred: a writable one that is not is a `DataCloneError` |
| connections and streams (`voda:net`) | not sent: a `DataCloneError`. A connection lives on its script's thread for its whole life; for a task per connection, give the task to `server.start(task)`, which makes each connection on its instance's thread |
| functions, symbols, promises, proxies, `WeakMap`, `SharedArrayBuffer`, `CryptoKey`, other native objects | not sent: a `DataCloneError` |

A value that refers to itself, or to one object from several places, arrives with the same shape: cycles and shared references are kept within one message. Nothing changes when a message cannot be sent. A reply that cannot be sent rejects the sender's promise with the `DataCloneError`. An instance's result is sent the same way; one that cannot be sent fails the instance with the `DataCloneError`.

### Transfer lists

The last argument `{transfer: […]}` of `start()`, `runAsync()`, `post()`, `sendAsync()`, `parent.post()` and `parent.sendAsync()` names what the sender gives up:

```
const frame = new ArrayBuffer(1 << 20);
inst.post({frame}, {transfer: [frame]});
//  now frame.detached === true and frame.byteLength === 0

await parent.sendAsync({sample}, {transfer: [sample]});
//  now sample.rate throws: this script let go of the sample
```

| Listed | The sender | The receiver |
|---|---|---|
| `ArrayBuffer` | is detached, also when the message does not hold it | gets the bytes in a new `ArrayBuffer`; views of it still share it |
| voda buffer, packet, sample | no longer holds it: its getters and methods throw a `TypeError` | the same object — also a writable one, which only a transfer can send |
| connection | refused: a `DataCloneError` |

Typed arrays (list their `.buffer`), detached buffers, an object listed twice and anything else are a `DataCloneError`. A message that cannot be sent changes nothing: no buffer is detached, no object let go. The bytes are copied once when the message is made, so the sender's memory is free as soon as it is sent; the receiver takes them over without another copy.

Once an argument has been packed successfully the transfer has taken place. If starting the instance fails afterwards (for example, the OS refuses a new thread), the sender still gave up the transferred values.

Messages are events: each one wakes the script it is for and runs its `onmessage` on that script's own thread, in the order they were sent. Nothing polls; a listening instance costs nothing while it waits. Messages sent to an instance before it has set `parent.onmessage` (it is still starting) wait for the handler. An exception thrown by an `onmessage` answering a `post` is uncaught and ends that script; for a `sendAsync`, it rejects the sender's promise. When an instance ends or is stopped, the sends it did not answer reject.

## Examples

| Script | Shows |
|---|---|
| [process.voda](async/process.voda) | stdout/stderr lines, stdin, exit codes, timeouts, onerror |
| [task.voda](async/task.voda) | `runAsync()`, `start()` and `waitAsync()`, concurrency, a failing instance, `stopAsync()` |
| [thread.voda](async/thread.voda) | simultaneous dedicated instances, a subsequent run on an idle worker, and uncached startup options |
| [worker.js](async/worker.js) | helper: one task instance, run by `task.voda` |
| [coro.voda](async/coro.voda) | a script inside the calling one: an HTTP server with a page that is loaded once, messages, errors, `close()` |
| [coro_page.js](async/coro_page.js) | helper: the page, run by `coro.voda` |
| [coro_runs.voda](async/coro_runs.voda) | an h2c server that answers each request in a run of its own, with bare waiting calls |
| [coro_runs_connection.js](async/coro_runs_connection.js) | helper: one connection of the server, a task |
| [coro_runs_handler.js](async/coro_runs_handler.js) | helper: answers one request, run by `coro_runs_connection.js` |
| [limits.voda](async/limits.voda) | folder limits: one page for many users, each with a data folder of its own, a shared folder and no plugins |
| [limits_page.js](async/limits_page.js) | helper: the page, run by `limits.voda` |
| [messages.voda](async/messages.voda) | messages both ways: `post()`, `sendAsync()`, replies, rejections, `parent.onmessage`, asking back, `close()` |
| [calculator.js](async/calculator.js) | helper: a listening task instance, run by `messages.voda` |
| [connections.voda](async/connections.voda) | a pool task per connection with `server.start(task)`; each instance asks the server for its settings by message |
| [handler.js](async/handler.js) | helper: the pool task of `connections.voda` |
| [transfer.voda](async/transfer.voda) | transfer lists: buffers handed to a worker and back, a detached sender, the refusals |
| [filter.js](async/filter.js) | helper: the worker of `transfer.voda` |
| [source.voda](async/source.voda) | one named source and two task instances receiving the same values |
| [source_worker.js](async/source_worker.js) | helper: a listening sink of `source.voda` |
| [timer.voda](async/timer.voda) | frames at an exact period, one tick, stop and restart |


# API: crypto

`globalThis.crypto` · `import {certificate, jwt, ssl} from "voda:crypto"`

Web Crypto, X.509 certificates, JSON Web Tokens and verified TLS contexts backed by BoringSSL. The global `crypto` is available at startup; `voda:crypto` loads on first import.

## Web Crypto

Each script and task has a read-only global property `crypto`. `crypto.subtle` returns the same `SubtleCrypto` object on each access. `Crypto`, `SubtleCrypto`, and `CryptoKey` support brand checks and cannot be directly constructed.

| API | Behavior |
|---|---|
| `crypto.getRandomValues(array)` | Fill an integer typed array in place and return it. Supports signed, unsigned, clamped, and BigInt typed arrays up to 65,536 bytes. |
| `crypto.randomUUID()` | Return a lowercase version 4 UUID string. |
| `key.type`, `key.extractable`, `key.algorithm`, `key.usages` | Read-only properties of a `CryptoKey`. Type is `secret`, `public`, or `private`. Editing the visible algorithm or usages object never changes the key's permissions. Generated public keys are always extractable. |

### SubtleCrypto

All methods return promises. Binary inputs take an `ArrayBuffer` or a typed-array or `DataView` byte range over a fixed-length, non-shared buffer. Input bytes are copied before the call returns. Algorithm names are ASCII case-insensitive; format, usage, and named-curve strings are case-sensitive. Pass an algorithm name or a dictionary with `name` and any required parameters.

| Method | Result |
|---|---|
| `digest(algorithm, data)` | Digest in an `ArrayBuffer`. |
| `encrypt(algorithm, key, data)`, `decrypt(algorithm, key, data)` | Ciphertext or plaintext in an `ArrayBuffer`. |
| `sign(algorithm, key, data)`, `verify(algorithm, key, signature, data)` | Signature in an `ArrayBuffer`, or a boolean indicating a match. |
| `generateKey(algorithm, extractable, usages)` | A key, or the pair `{publicKey, privateKey}`. |
| `importKey(format, data, algorithm, extractable, usages)`, `exportKey(format, key)` | A key on import; an `ArrayBuffer` or JWK object on export. |
| `deriveBits(algorithm, baseKey[, length])` | Derived bits in an `ArrayBuffer`. Length is in bits. For ECDH and X25519, omitted or `null` length returns the full secret. |
| `deriveKey(algorithm, baseKey, derivedKeyType, extractable, usages)` | A derived key, with permissions independent of `deriveBits`. |
| `wrapKey(format, key, wrappingKey, wrapAlgorithm)` | Encrypted export of an extractable key, in an `ArrayBuffer`. |
| `unwrapKey(format, data, unwrappingKey, unwrapAlgorithm, keyAlgorithm, extractable, usages)` | Decrypt and import a wrapped key without returning its plaintext. |
| `encapsulateBits(algorithm, encapsulationKey)` | `{sharedKey, ciphertext}`, both `ArrayBuffer`s: a new 32-byte shared secret and the ciphertext that carries it to the holder of the private key. Needs the public key's `encapsulateBits` usage. |
| `encapsulateKey(algorithm, encapsulationKey, sharedKeyAlgorithm, extractable, usages)` | `{sharedKey, ciphertext}` with the secret imported as a `raw-secret` key of `sharedKeyAlgorithm` (AES, HMAC, HKDF or PBKDF2, read as for `importKey`). Needs `encapsulateKey`. |
| `decapsulateBits(algorithm, decapsulationKey, ciphertext)` | The shared secret in an `ArrayBuffer`. Needs the private key's `decapsulateBits` usage. |
| `decapsulateKey(algorithm, decapsulationKey, ciphertext, sharedKeyAlgorithm, extractable, usages)` | The shared secret as a key, as for `encapsulateKey`. Needs `decapsulateKey`. |
| `getPublicKey(key, usages)` | The public key of any asymmetric private key, extractable, with `usages` (which must be valid for a public key of its algorithm). The private key need not be extractable. |

The key encapsulation methods, `getPublicKey`, the post-quantum algorithms and the `raw-public`, `raw-private`, `raw-seed` and `raw-secret` formats follow the WICG [Modern Algorithms in WebCrypto](https://wicg.github.io/webcrypto-modern-algos/) draft, as Chromium and Node.js do.

### Algorithms and key formats

| Algorithm | Parameters and allowed usages | Formats |
|---|---|---|
| `SHA-1`, `SHA-256`, `SHA-384`, `SHA-512`, `SHA3-256`, `SHA3-384`, `SHA3-512` | Digest only. | — |
| `HMAC` | Generate, import, or derive with `{name, hash, length?}`. Length is in bits; generation defaults to the hash block size. Usages: `sign`, `verify`. | `raw`, `jwk` |
| `AES-GCM` | Generate or derive with `{name, length}`, using a 128-, 192-, or 256-bit key. Encrypt/decrypt/wrap/unwrap with `{name, iv, additionalData?, tagLength?}`. Tags are 32, 64, 96, 104, 112, 120 or 128 bits (default 128) and are appended to ciphertext. Usages: `encrypt`, `decrypt`, `wrapKey`, `unwrapKey`. | `raw`, `jwk` |
| `AES-CBC`, `AES-CTR` | Same key lengths and usages as AES-GCM. CBC uses a 16-byte `iv` and PKCS#7 padding. CTR uses a 16-byte `counter` and a `length` of 1–128 bits for the low counter field. | `raw`, `jwk` |
| `AES-KW` | Same key lengths; `wrapKey` and `unwrapKey` only. RFC 3394 requires plaintext of at least 16 bytes and a multiple of 8 bytes. JWK JSON may be space-padded to fit. | `raw`, `jwk` |
| `HKDF`, `PBKDF2` | Import a non-extractable base key. HKDF takes `{name, hash, salt, info}`; PBKDF2 takes `{name, hash, salt, iterations}`. Output length is a multiple of 8 bits; HKDF is limited to 255 hash output lengths. Usages: `deriveKey`, `deriveBits`. | `raw` import only |
| `Ed25519` | Use the algorithm name for key and signing operations. Usages: private `sign`, public `verify`. | Public: `raw`, `spki`, `jwk`. Private: `pkcs8`, `jwk`. |
| `ECDSA` | Generate/import with `{name, namedCurve}`; sign/verify with `{name, hash}`. Signatures are fixed-width `r \|\| s`. Usages: private `sign`, public `verify`. | Public: `raw`, `spki`, `jwk`. Private: `pkcs8`, `jwk`. |
| `ECDH`, `X25519` | ECDH generation/import requires `namedCurve`. Both derive with `{name, public: peerKey}`. Usages: private `deriveKey` and `deriveBits`; public keys have no usages. | Public: `raw`, `spki`, `jwk`. Private: `pkcs8`, `jwk`. |
| `RSA-OAEP`, `RSA-PSS`, `RSASSA-PKCS1-v1_5` | Generate with `{name, modulusLength, publicExponent, hash}`; exponent is a big-endian `Uint8Array`. Import with `{name, hash}`. OAEP takes an optional byte `label`; usages are public `encrypt`/`wrapKey` and private `decrypt`/`unwrapKey`. PSS requires `saltLength` in bytes; PSS and PKCS#1 signing use private `sign` and public `verify`. | Public: `spki`, `jwk`. Private: `pkcs8`, `jwk`. |
| `ML-DSA-44`, `ML-DSA-65`, `ML-DSA-87` | FIPS 204. Use the algorithm name for keys; sign/verify with `{name, context?}`, where `context` is a byte string of at most 255 bytes (empty or omitted: none) that a signature is bound to. Signing is hedged, so two signatures of one message differ. Usages: private `sign`, public `verify`. | Public: `raw-public`, `spki`, `jwk`. Private: `raw-seed`, `pkcs8`, `jwk`. Not `raw`. |
| `SLH-DSA-SHA2-128s`, `SLH-DSA-SHAKE-256f` | FIPS 205, the stateless hash-based scheme, with the same parameters and usages as ML-DSA. Signatures are large (7,856 and 49,856 bytes) and signing is slow, `-128s` most of all. | Public: `raw-public`, `spki`, `jwk`. Private: `raw-private`, `pkcs8`, `jwk`. Not `raw`. |
| `ML-KEM-768`, `ML-KEM-1024` | FIPS 203 key encapsulation with the methods above. Usages: public `encapsulateKey`, `encapsulateBits`; private `decapsulateKey`, `decapsulateBits`. A ciphertext of the right size that was changed decapsulates to a different, pseudorandom secret (implicit rejection), so authenticate what the secret protects; a ciphertext of another size fails. | Public: `raw-public`, `spki`, `jwk`. Private: `raw-seed`, `pkcs8`, `jwk`. Not `raw`. |

Named curves are `P-256`, `P-384` and `P-521`. Hash parameters use SHA-1 or the listed SHA-2 variants; SHA-3 is available for `digest`. SPKI and PKCS#8 are binary DER; JWK uses unpadded base64url. RSA private JWK requires the two-prime CRT fields. HKDF/PBKDF2 and agreement can derive AES or HMAC keys; agreement can also derive a non-extractable HKDF/PBKDF2 base key. Use a unique AES-GCM IV for each encryption under a key.

`raw-secret` is another name for `raw` on secret keys, and `raw-public` on the public keys of Ed25519, X25519, ECDSA and ECDH. A post-quantum private key is its FIPS seed (32 bytes for ML-DSA, 64 for ML-KEM) or, for SLH-DSA, its raw private key; PKCS#8 holds the same seed-only form (RFC 9881, RFC 9935, RFC 9909), and a PKCS#8 key in the expanded or "both" form of other libraries is a `DataError`. A JWK of these algorithms is `{kty: "AKP", alg: name, pub, priv?}` (draft-ietf-cose-dilithium), with `pub` the raw public key and `priv` the seed or raw private key; on import `alg` must name the algorithm and `pub` must match `priv`. ML-KEM-512, the other SLH-DSA parameter sets, HashSLH-DSA and X-Wing are not available (`NotSupportedError`).

### Errors and runtime limits

- `TypeError` for incorrect argument types or missing fields; `TypeMismatchError` for a non-integer view passed to `getRandomValues`; `QuotaExceededError` above its byte quota.
- `SyntaxError` for forbidden or empty secret/private key usages; `DataError` for invalid key material or incompatible JWK metadata; `NotSupportedError` for unsupported algorithms, curves, operations, or key formats.
- `InvalidAccessError` for key algorithm, usage, type, or extractability mismatches, and `getPublicKey` of a key that is not private; `OperationError` for invalid cryptographic parameters (a `context` over 255 bytes, an ML-KEM ciphertext of the wrong size), failed operations, or resource limits. A mismatched signature resolves to `false`. All of them except `TypeError` are `DOMException` objects with this `name`.
- At most 64 pending operations and 128 MiB of input snapshots process-wide; at most 64 MiB per buffer, 1 MiB per secret key, 16 KiB for DER imports, and 8,192 bits per RSA modulus. RSA generation starts at 512 bits with a public exponent of at most 32 significant bits. PBKDF2 is limited to 1 MiB of output and ten million HMAC rounds per operation.
- Keys are local to a script runtime. `structuredClone` rejects them and task messages do not carry live keys. Use explicit export/import for extractable keys, or put the key in a certificate, which other scripts share.

## Certificates

A `certificate` is an X.509 certificate, the chain that comes with it (the intermediates, leaf excluded) and optionally its private key. It never changes once made. It goes to other scripts, tasks and threads by reference: task arguments, messages, results, `structuredClone` and transfer lists all keep the same certificate, key included, and the sender keeps using it. Give it to the TLS options of every secure `voda:net` module and to `ssl` wherever PEM text works.

```
import {certificate} from "voda:crypto";
import {server} from "voda:net:https";

const dev = certificate.create({subject: {CN: "localhost"}, altNames: ["localhost", "127.0.0.1"]});
new server({cert: dev});                        // the key comes with it
// a client trusts it with {ca: dev}
```

### Make or read one

| API | Behavior |
|---|---|
| `certificate.from(input[, {password, key}])` | From PEM, DER or PKCS#12 — told apart by the content — as text, an `ArrayBuffer`, a typed array, a `DataView` or a voda buffer. In PEM the first certificate is the leaf and the rest its chain; at most one private key (PKCS#8, encrypted PKCS#8, RSA or EC, also the encrypted `Proc-Type` form). `key` attaches a private key: PEM or DER PKCS#8 text or bytes, or a private Web Crypto `CryptoKey` (or a key pair). `password` opens an encrypted key or PKCS#12. A certificate as `input` is taken as it is. |
| `certificate.fromAll(input[, {password}])` | Every certificate in the input, each on its own, keys ignored — a trust bundle. |
| `certificate.load(path[, {password, keyFile}])` `await certificate.loadAsync(...)` | `from()` of a file; `keyFile` reads the private key from a second file. The file is read off the script's thread. Paths are relative to the current folder. |
| `certificate.loadAll(path[, {password}])` `await certificate.loadAllAsync(...)` | `fromAll()` of a file. |
| `certificate.create(options)` | A new certificate signed by `issuer`, or self-signed without one. See create options. |
| `new certificate()` | Throws: use the functions above. |

### create options

| Option | Meaning |
|---|---|
| `subject` | Required. `{CN: "name", O: "org", ...}` or `"CN=name,O=org"` (no escapes or multi-valued names in the text form). Fields are short names (`CN`, `O`, `OU`, `C`, `ST`, `L`, `emailAddress` ...). |
| `altNames` | An array of names: an IP literal becomes an IP name, text with `@` an email, text with `://` a URI, anything else a DNS name (`*.example.com` included). TLS clients check these, never the CN. |
| `days` | Validity from `notBefore`, 1 to 36500. Default 365. |
| `notBefore`, `notAfter` | A `Date` or milliseconds since 1970. `notBefore` defaults to now; give `days` or `notAfter`, not both. |
| `key` | The private key: a Web Crypto `CryptoKey` or key pair (ECDSA P-256/P-384/P-521, Ed25519, RSASSA-PKCS1-v1_5, RSA-PSS, ML-DSA-44/65/87, ML-KEM-768/1024) or PEM / DER PKCS#8. Omitted: a new P-256 key. A key made with `extractable: false` signs and serves TLS, but is never written out. An ML-KEM key can not sign, so its certificate needs an `issuer` and can not be a CA: others encapsulate to its public key (RFC 9935). SLH-DSA keys are refused: BoringSSL's X.509 code has no SLH-DSA signatures. |
| `issuer` | The CA that signs it: a certificate with its private key and `isCA`. The new certificate's chain is the issuer (unless it is a root) and the issuer's chain. Omitted: self-signed. |
| `ca`, `pathLength` | `ca: true` makes a CA; `pathLength` (0–255, needs `ca`) limits the CAs below it. |
| `keyUsage` | `digitalSignature`, `nonRepudiation`, `keyEncipherment`, `dataEncipherment`, `keyAgreement`, `keyCertSign`, `cRLSign`, `encipherOnly`, `decipherOnly`. Default: a CA `digitalSignature, keyCertSign, cRLSign`; a leaf `digitalSignature` (+ `keyEncipherment` for RSA); a self-signed leaf also `keyCertSign`, so it can be its own trust anchor; an ML-KEM leaf only `keyEncipherment`. |
| `extKeyUsage` | `serverAuth`, `clientAuth`, `emailProtection`, `codeSigning`, `OCSPSigning`, `timeStamping`. Default: none for a CA, `serverAuth, clientAuth` for a leaf. |
| `serialNumber` | Hex, 1 to 40 digits, not zero. Default 128 random bits. |
| `hash` | `"SHA-256"` (default), `"SHA-384"` or `"SHA-512"`. Ed25519 and ML-DSA ignore it: they hash on their own. |

### Properties

| Property | Value |
|---|---|
| `subject`, `issuer` | The name as RFC 4514 text: `"O=voda,CN=api.test"`. |
| `subjectFields`, `issuerFields` | `{CN: "api.test", O: "voda"}`; a field that repeats is an array. |
| `serialNumber` | Upper-case hex. |
| `notBefore`, `notAfter` | `Date`s. |
| `altNames` | `{dns: [], ip: [], email: [], uri: []}`. |
| `isCA`, `pathLength` | The basic constraints; `pathLength` is `null` without a limit. |
| `keyUsage`, `extKeyUsage` | Arrays of the names above, or `null` when the extension is absent (every use allowed). |
| `selfSigned` | Issued by itself and signed with its own key. |
| `fingerprint` | SHA-256 of the DER, `"AB:CD:..."`. |
| `publicKey` | `{type: "EC" \| "RSA" \| "Ed25519" \| "ML-DSA-44" \| "ML-DSA-65" \| "ML-DSA-87" \| "ML-KEM-768" \| "ML-KEM-1024", namedCurve?, bits, spki}`; `spki` is an `ArrayBuffer` for `crypto.subtle.importKey("spki", ...)`. |
| `hasPrivateKey` | Whether the key came with it. |
| `chain` | The intermediates as certificates (a new array on each read). |

### Verify and export

| API | Behavior |
|---|---|
| `c.verify([{ca, hostname, time, purpose}])` `await c.verifyAsync(...)` | Build and check the chain from `c` through its `chain` to a trust anchor. `ca` is a certificate, PEM text or bytes (every certificate in it) or an array of these; omitted, the system trust store (on Linux `SSL_CERT_FILE` / `SSL_CERT_DIR`). `hostname` is a DNS name or an IP checked against `altNames`, and an empty one is an error; `time` a `Date` or milliseconds (default now); `purpose` `"server"` or `"client"`. Returns `{valid, code, error, chain}`: a failed check is a result — `valid: false`, the OpenSSL `code` and its text in `error` (`"certificate has expired"`, `"Hostname mismatch"`, `"unable to get local issuer certificate"` ...) — and `chain` holds the certificates checked, leaf first. Bad options throw. The work runs off the script's thread. |
| `c.toPEM([{privateKey}])` | The leaf and its chain as PEM text; with `privateKey: true` the key too (PKCS#8). |
| `c.toDER()` | The leaf's DER in an `ArrayBuffer`. |
| `c.toPKCS12([{password}])` | Leaf, chain and key as PKCS#12 in an `ArrayBuffer`; needs the key. |
| `c.save(path[, {privateKey}])` `await c.saveAsync(...)` | Write `toPEM()` to a file, off the script's thread. A new file takes the place of an old one, so a reader sees the old or the new one and a failure leaves the old one as it was; a link stays, and the file it names is replaced. With the key the file is made owner-only (0600) before the key is written. |

### Errors

Every error throws (or rejects, for the `Async` forms) an `Error` whose message names the problem:

- input: `not a PEM, DER or PKCS#12 certificate`, `the input is empty`, `no certificate in the PEM text`, `the PEM block "..." has no END line`, `a PEM "CERTIFICATE" block is damaged`, `more than one private key`, `must be text, an ArrayBuffer, a typed array or a voda buffer`;
- keys and passwords: `the private key is encrypted - pass its password`, `wrong password, or the private key is damaged`, `the PKCS#12 data needs a password`, `the private key does not match the certificate`, `the private key is not extractable`, `it has no private key`, `the CryptoKey is not a private key`, `the CryptoKey can not sign`, `SLH-DSA certificates are not supported`;
- files: `can not read "path": reason`, `is larger than 16 MiB - not a certificate`, `cannot write "path": reason`;
- options: `unknown option "x" - use ...`, `... must be a string`, `... must be true or false`, `... must be a Date or milliseconds since 1970`, and for `create` `subject is missing`, `unknown subject field`, `is not a DNS name, an IP, an email or a URI`, `unknown keyUsage` / `extKeyUsage`, `days must be a whole number from 1 to 36500`, `give days or notAfter, not both`, `notAfter must be after notBefore`, `the issuer has no private key`, `the issuer is not a CA`, `an ML-KEM key can not sign its own certificate - give an issuer`, `an ML-KEM key can not be a CA`, `pathLength needs ca: true`, `serialNumber must be 1 to 40 hex digits`, `hash must be ...`.

### In TLS options

The secure modules of `voda:net` (TLS, HTTPS, WSS, QUIC, HTTP/3) and `ssl` take:

| Option | Side | Value |
|---|---|---|
| `cert` | server | A certificate with its key, or PEM / DER / PKCS#12 text or bytes. The chain goes to clients after the leaf. |
| `key` | server | The private key when `cert` has none: PEM or DER text or bytes. Needs `cert`. |
| `password` | server | Opens an encrypted `key` or a PKCS#12 `cert`. |
| `ca` | client | The trust anchors: a certificate, PEM text or bytes, or an array of these. Omitted: the system trust store. |

Key exchange is post-quantum by default: BoringSSL offers the hybrid group X25519MLKEM768 first and falls back to X25519, P-256 and P-384 for peers without it. A server's certificate may have an ECDSA, RSA, Ed25519 or ML-DSA key; every voda client and server accepts ECDSA (P-256/P-384/P-521), RSA, Ed25519 and ML-DSA signatures, also with `verify: false`. ML-DSA needs TLS 1.3 and a peer that offers it, which other TLS stacks mostly do not yet: serve the public web with a classical certificate.

They are read when the server or client is made, so a bad certificate, a missing key or an empty `ca` array throws there. A connection's `peerCertificate` is the certificate the peer sent (without its key), or `null`.

For a script with folder limits, `load()`, `loadAll()` and `keyFile` read from `data` and `shared`, and `save()` writes in `data`.

## JSON Web Tokens

`jwt` makes, reads and checks signed JSON Web Tokens (JWS compact form, RFC 7519). It wraps [jwt-cpp](https://github.com/Thalhammer/jwt-cpp) and keeps its API in camelCase: `jwt::create().set_issuer()` is `jwt.create().setIssuer()`, `jwt::verify().allow_algorithm()` is `jwt.verify().allowAlgorithm()` and `jwt::algorithm::rs256{pub, priv}` is `jwt.algorithm.rs256(pub, priv)`. Everything is synchronous: there is no I/O, and one signature takes microseconds.

```
import {jwt} from "voda:crypto";

const hs = jwt.algorithm.hs256("secret");
const token = jwt.create().setIssuer("auth").setSubject("user-42").setIssuedNow().setExpiresIn(3600)
    .setPayloadClaim("role", "admin").sign(hs);

const verifier = jwt.verify().allowAlgorithm(hs).withIssuer("auth").leeway(30);
const d = verifier.verify(token);       // throws on any failure, error.code says why
d.subject, d.getPayloadClaim("role")   // "user-42", "admin"
```

### Algorithms

An algorithm is the algorithm and its key; it never changes. Give it to `sign()` and to `allowAlgorithm()`. Its `name` is the JWS `alg` it signs and verifies.

| API | `alg` | Key |
|---|---|---|
| `jwt.algorithm.hs256(secret)`, `hs384`, `hs512` | `HS256`, `HS384`, `HS512` | The shared secret: text (its UTF-8 bytes), an `ArrayBuffer`, a typed array, a `DataView`, a voda buffer, or an HMAC `CryptoKey` for the same hash. |
| `jwt.algorithm.rs256(publicKey[, privateKey, publicKeyPassword, privateKeyPassword])`, `rs384`, `rs512` | `RS256` ... | RSA, PKCS#1 v1.5. |
| `ps256(...)`, `ps384`, `ps512` | `PS256` ... | RSA, PSS with a salt as long as the hash. |
| `es256(...)`, `es384`, `es512` | `ES256` ... | EC P-256, P-384, P-521 (each algorithm takes only its curve). |
| `ed25519(...)` | `EdDSA` | Ed25519. |

The asymmetric algorithms take the arguments of jwt-cpp. `publicKey` and `privateKey` are each one of:

- PEM text or bytes: for `publicKey` a public key (SPKI) or a certificate, for `privateKey` PKCS#8, encrypted PKCS#8, or RSA / EC in the old forms (also encrypted). The passwords open encrypted PEM;
- a `certificate`: its public key for `publicKey`, its private key for `privateKey`;
- a Web Crypto `CryptoKey`: a public or private key for `publicKey`, a private key for `privateKey`. A key made with `extractable: false` works;
- `""`, `null` or `undefined`: none.

As in jwt-cpp, the private key, when given, is used to verify as well, and `publicKey` is then not read (`rs256("", privatePem)` signs and verifies). With only a public key the algorithm verifies; `sign()` with it throws. `none`, `ES256K` and `Ed448` are not offered: BoringSSL has none of them. A token that uses one is rejected by `verify()` as `wrong_algorithm`.

### Create

`jwt.create()` returns a builder. Each setter returns the builder, so calls chain; the builder can sign more than once. Claims set twice keep the last value.

| API | Sets |
|---|---|
| `setType(text)`, `setContentType(text)`, `setKeyId(text)` | Header `typ`, `cty`, `kid`. |
| `setIssuer(text)`, `setSubject(text)`, `setId(text)` | `iss`, `sub`, `jti`. |
| `setAudience(text \| [text, ...])` | `aud`: a string, or an array of at least one string. |
| `setExpiresAt(date)`, `setNotBefore(date)`, `setIssuedAt(date)` | `exp`, `nbf`, `iat` as whole seconds since 1970. Only a `Date` (1970 to 9999) is taken: a number would be ambiguous between seconds and milliseconds. |
| `setIssuedNow()` | `iat` = now. |
| `setExpiresIn(seconds)` | `exp` = now + seconds (a whole number, 0 to 100 years). |
| `setHeaderClaim(name, value)`, `setPayloadClaim(name, value)` | Any claim. `value` is a string, a number, `true`/`false`, `null`, an array or an object (as `JSON.stringify` writes it), or a `Date`, written as whole seconds. A whole number up to 2^53 is written without a fraction. |
| `sign(algorithm)` | Returns the token as a string. The header gets `alg` from the algorithm. Keys are written in sorted order. |

### Decode

`jwt.decode(token)` splits and parses a token without checking its signature or claims, and returns a decoded token. Use it to read `kid` before choosing a key; trust nothing in it until `verify()` has passed. A malformed token throws: `malformed token: a JWT has 3 parts separated by '.', this has N`, `... it is not base64url JSON (...)`, also for objects and arrays nested deeper than 100 levels, `... its header or payload is not a JSON object`.

| Property / method | Value |
|---|---|
| `token` | The token text. |
| `signature` | The signature bytes, an `ArrayBuffer`. |
| `header`, `payload` | The parsed JSON objects (a new object on each read). |
| `algorithm`, `type`, `contentType`, `keyId` | Header `alg`, `typ`, `cty`, `kid`. |
| `issuer`, `subject`, `id` | `iss`, `sub`, `jti`. |
| `audience` | `aud`, always an array (a single string becomes `[aud]`). |
| `expiresAt`, `notBefore`, `issuedAt` | `exp`, `nbf`, `iat` as `Date`s; a value that is not a number is returned as it is. |
| `getHeaderClaim(name)`, `getPayloadClaim(name)` | Any claim as its JSON value. |

A claim that is not in the token reads as `undefined` (jwt-cpp throws instead); a claim that is JSON `null` reads as `null`.

### Verify

`jwt.verify()` returns a verifier. Each setting returns the verifier; set it up once and verify many tokens with it. A later setting of the same claim replaces the earlier one.

| API | Checks |
|---|---|
| `allowAlgorithm(algorithm)` | Accept tokens whose header `alg` is `algorithm.name`, checked with its key. Call it once per algorithm; the last one of a name wins. With none allowed every token fails. |
| `withIssuer(text)`, `withSubject(text)`, `withId(text)` | `iss`, `sub`, `jti` equal the text. |
| `withType(text)` | Header `typ` equals the text, ignoring case. |
| `withAudience(text \| [text, ...])` | Every audience given is in `aud` (as jwt-cpp: all of them, not one of them). |
| `withClaim(name, value)` | The payload claim has the type and the value of `value` (any value `setPayloadClaim` takes, except `null`); arrays and objects compare as JSON. |
| `leeway(seconds)` | Clock skew allowed for `exp`, `nbf` and `iat`. Default 0. |
| `expiresAtLeeway(seconds)`, `notBeforeLeeway(seconds)`, `issuedAtLeeway(seconds)` | The leeway for one of them, in place of `leeway`. |
| `verify(token)` | Check a token string or a `jwt.decode()` result: the algorithm, the signature, every claim set above, and `exp` (now is not after it), `nbf` and `iat` (now is not before them) when the token has them. Returns the decoded token (the same object when one was given). |

A token that fails throws an `Error` with a `code`. Every code means the token must not be trusted:

| `error.code` | Message (after `jwtVerifier.verify: `) |
|---|---|
| `malformed_token` | `malformed token: ...` as for `decode()` |
| `wrong_algorithm` | `algorithm "RS256" is not allowed - add it with allowAlgorithm()`, `the token has no "alg" header` |
| `unsupported_critical_header` | `the token needs header extensions ("crit"), and none is supported` |
| `invalid_signature` | `invalid signature` |
| `missing_claim` | `claim "iss" is missing` |
| `claim_type_mismatch` | `claim "exp" has the wrong type` |
| `claim_value_mismatch` | `claim "iss" does not match` |
| `audience_mismatch` | `claim "aud" does not contain every expected audience` |
| `token_expired` | `token expired (exp)` |
| `token_not_yet_valid` | `token is not valid yet (nbf)` |
| `token_issued_in_future` | `token was issued in the future (iat)` |
| `invalid_token` | Any other failure jwt-cpp reports. |

### Errors

A bad argument throws an `Error` without a `code`. The message starts with the call (`jwt.algorithm.rs256: `, `jwtBuilder.setIssuer: `, `jwtVerifier.withClaim: ` ...) and names the problem:

- keys: `no key - pass a public key to verify, a private key to sign and verify`, `RS256 needs an RSA key, the key is EC`, `ES256 needs an EC P-256 key, the key is EC with 384 bits`, `privateKey: not a PEM private key, or a wrong password`, `publicKey: not a PEM public or certificate key, or a wrong password`, `privateKey: the certificate has no private key`, `privateKey: the CryptoKey is a public key`, `the CryptoKey is a secret key`, `secret is missing`, `secret is empty`, `secret: the CryptoKey is not an HMAC key`, `secret: the CryptoKey is an HMAC key for SHA-512, not for this algorithm`;
- values: `... must be a string`, `... must be a Date`, `... must be a valid Date between 1970 and 9999`, `seconds must be a whole number of seconds from 0 to ...`, `audience must be a string or an array of strings`, `name is empty`, `value must be a JSON value ...`, `value must be a finite number`, `value must not be null`, a circular object;
- use: `sign needs an algorithm`, `RS256 has no private key - make it with (publicKey, privateKey)`, `verify needs a token string or a jwt.decode() result`, a missing argument, `new jwt()` and the other constructors (`use jwt.create()` ...).

Algorithms, builders, verifiers and decoded tokens stay in the script that made them: `structuredClone` and task messages refuse them (`this object cannot be cloned`). Send the token string, or the PEM text or certificate the keys come from.

## TLS API

| API | Behavior |
|---|---|
| `new ssl({mode: "client", hostname, ca?})` | Verify the server's certificate chain and expected DNS name or IP. The default mode is client; `hostname` is required. Omit `ca` for the TLS library's default CA file and directory, or give certificates or PEM as in the TLS options. On Linux the default locations honor `SSL_CERT_FILE` and `SSL_CERT_DIR`. |
| `new ssl({mode: "server", cert, key?, password?})` | A certificate with its key, or the chain (leaf first) and a matching `key` as PEM / DER / PKCS#12 text or bytes. |
| `.mode`, `.hostname` | Read-only context role and expected client-side identity. The hostname is empty on server contexts. |

Both modes allow TLS 1.2 and 1.3. Construction throws for incomplete or invalid credentials and for unknown options. The TLS context configures a transport but does not open a connection or listener on its own.

## Native transport integration

Resolve the `ssl` object's `ssl_impl` in the binding and call `make_stream(std::move(socket))`. This wraps the supplied Asio transport and sends the expected DNS name as SNI for clients. Perform the TLS handshake with the matching client or server role before transferring data. C++ callers can also use the `make_client_security_context()` and `make_server_security_context()` helpers directly; both take PEM text or `voda::crypto::certificate` objects.

A certificate is the `voda::icertificate` interface of `voda/objects.hpp` to native code and plugins: the leaf, chain and PKCS#8 key as DER, and whether a script may export the key. A plugin that gets one from a script (`arg_t<std::shared_ptr<iobject>>` and `query_cast`) reads it there; a plugin that makes its own implementation and hands it to a script gets a `certificate` object there, parsed once from the DER.

## Examples

| Script | Shows |
|---|---|
| [main.voda](crypto/main.voda) | verified client context and a server context from a certificate |
| [certificate_create.voda](crypto/certificate_create.voda) | a CA and a server certificate it signs, used by an HTTPS server and client |
| [certificate_load.voda](crypto/certificate_load.voda) | save with the key, load PEM and PKCS#12, a key in its own file, inspect every property |
| [certificate_verify.voda](crypto/certificate_verify.voda) | verify a chain: trust anchors, hostname, time, purpose, and the failures |
| [certificate_tasks.voda](crypto/certificate_tasks.voda) | a certificate sent to a task that runs a TLS server with it |
| [certificate_task_server.js](crypto/certificate_task_server.js) | helper: the task of `certificate_tasks.voda` |
| [jwt_hmac.voda](crypto/jwt_hmac.voda) | create, decode and verify HS256 tokens, and each way verification fails |
| [jwt_https.voda](crypto/jwt_https.voda) | an HTTPS API that checks ES256 Bearer tokens, the key taken from a certificate |
| [web_crypto.voda](crypto/web_crypto.voda) | randomness, SHA-3, PBKDF2, authenticated encryption, and wrapping |
| [web_crypto_keys.voda](crypto/web_crypto_keys.voda) | Ed25519 signatures, X25519 agreement, and key import/export |
| [web_crypto_pq.voda](crypto/web_crypto_pq.voda) | post-quantum ML-DSA and SLH-DSA signatures with context strings, ML-KEM key encapsulation, and their key formats |
| [certificate_pq.voda](crypto/certificate_pq.voda) | an ML-DSA CA and server certificate used by HTTPS, and an ML-KEM certificate for key exchange |


# API: convert

import … from `"voda:convert"` — json, cbor, msgpack, bson, ubjson, bjdata

Converts JS objects to bytes and back: as UTF-8 JSON text or in one of the binary formats. Use it to store a value in a file or a database, or to send it over a socket. Loaded on first import.

## Formats

Each export is an object with the same two functions.

| Export | Format |
|---|---|
| `json` | JSON text, UTF-8 encoded (RFC 8259) |
| `cbor` | Concise Binary Object Representation (RFC 8949) |
| `msgpack` | MessagePack |
| `bson` | Binary JSON, as MongoDB stores it; the top level must be an object |
| `ubjson` | Universal Binary JSON |
| `bjdata` | Binary JData, UBJSON with more number types |

## Functions

| API | Behavior |
|---|---|
| `<format>.encode(value)` | returns a new `ArrayBuffer` with `value` in the format. `value` must be an object or an array; it is converted as `JSON.stringify()` does: `toJSON()` is called (a `Date` becomes its ISO string), `undefined`, functions and symbols are left out of objects and become `null` in arrays, `NaN` and `Infinity` become `null`. The keys of an object are written in sorted order, not in the order of the object. Integers stay integers in the binary formats |
| `<format>.decode(data)` | reads `data`, an `ArrayBuffer`, a typed array or a `DataView`, and returns the value. All bytes must belong to one value. A binary string of CBOR, MessagePack, BSON or BJData becomes `{bytes: [...], subtype: n}`, with `subtype` `null` when the data has none |

## Errors

Both functions throw at once; nothing is returned in part.

| Cause | Error |
|---|---|
| no argument | `TypeError`: the function needs 1 argument |
| `encode()` of a string, number, boolean, `null` or `undefined` | `<format>.encode: the value must be an object or an array` (`TypeError`) |
| `encode()` of a cycle, a `BigInt`, or objects and arrays nested deeper than 1000 levels | `<format>.encode:` and the reason (`TypeError`) |
| `bson.encode()` of an array | `bson.encode: to serialize to BSON, top-level type must be object, but is array` (`TypeError`) |
| `decode()` of anything but bytes, or of a `SharedArrayBuffer` | `<format>.decode: the data must be an ArrayBuffer, a typed array or a DataView` (`TypeError`) |
| `decode()` of bytes that are not one complete value of the format: cut short, wrong, or followed by more bytes | `<format>.decode:` and what the reader found, with the byte position (`SyntaxError`) |
| `decode()` of objects and arrays nested deeper than 1000 levels | `<format>.decode: the data is nested deeper than 1000 levels` (`RangeError`); the reader stops there, so no data can exhaust the stack. On a small `stackSize` both functions stop at fewer levels |
| `decode()` of data that declares more values than it has bytes: a UBJSON typed container of `null`, `true` or `false`, which gives a count but no bytes per item (BJData does not allow these containers: `SyntaxError`) | `<format>.decode: the data declares more values than it has bytes` (`RangeError`); the reader stops before it makes them, so a few bytes cannot fill the memory |

The values are plain JSON: a `Map`, a `Set` or a typed array is encoded as JSON.stringify() sees it, and a `BigInt` throws. Integers beyond 2^53 lose precision when they are decoded to a JS number. To pass values with all their types to another script, use the messages of `voda:async`.

## Examples

| Script | Shows |
|---|---|
| [convert.voda](convert/convert.voda) | one object in every format, sizes, decoding from a typed array, errors |


# API: fs

import * as fs from `"voda:fs"` — or `import {file, path} from "voda:fs"`

`std::filesystem` and file streams, exposed as JS classes and functions. Paths convert to strings with `toString()`; errors are thrown as JS exceptions.

`voda:fs` loads on first import. A native binding can return a `path` before that; it has the same prototype as paths made through the module.

## Functions

| Group | Functions |
|---|---|
| paths | `absolute`, `canonical`, `weaklyCanonical`, `relative`, `proximate`, `currentPath`, `tempDirectoryPath`, `readSymlink` |
| queries | `exists`, `equivalent`, `fileSize`, `hardLinkCount`, `lastWriteTime`, `fileTimeNow`, `space`, `status`, `symlinkStatus` |
| create | `createDirectory`, `createDirectories`, `createHardLink`, `createSymlink`, `createDirectorySymlink` |
| copy | `copy`, `copyFile`, `copySymlink`, `fileCopy(from, to, cb(copied, total))` |
| modify | `remove`, `removeAll`, `rename`, `resizeFile`, `permissions` |
| iterate | `directory(path, cb, recursive)` — return `false` from `cb` to stop early |

`space()` returns `{available, capacity, free}`. `status()` returns the file type, size, timestamps and permission flags.

`fileCopy()` rejects a destination that names the source, including hard-link and symlink aliases. The destination gets the permissions of the source, as with `copyFile()`. It streams to the destination; a later write error or throwing progress callback can leave a partial destination.

`copy()` refuses to copy a folder into itself. `directory()` lists everything before it calls `cb`, and throws when it cannot read a folder to its end.

## Folder limits

For a script with folder limits every function, `path` property and `file` that touches the disk checks its names. Relative names start in `data`, and `currentPath()` and `tempDirectoryPath()` return it. Reading works in `data` and `shared`, writing in `data`. Functions that create links throw, and a recursive `copy()` refuses a folder that has links in it.

## Permissions

`ownerRead`, `ownerWrite`, `ownerExec`, `groupRead`, `groupWrite`, `groupExec`, `othersRead`, `othersWrite`, `othersExec`, `setUid`, `setGid`, `stickyBit`. Combine with `|` and pass `permReplace` to replace the mode (`permNone` is no permission at all), `permAdd` to add the bits or `permRemove` to remove them.

## path

| API | Behavior |
|---|---|
| `new path(value)` | construct from a string or another path |
| `.toString()` | the path as a string |
| `.isAbsolute`, `.isRelative`, `.empty` | flags |
| `.rootName`, `.rootDirectory`, `.rootPath`, `.relativePath`, `.parentPath`, `.filename`, `.stem`, `.extension` | parts (path objects; call `toString()`) |
| `.hasRootName`, `.hasRootDirectory`, `.hasRootPath`, `.hasRelativePath`, `.hasParentPath`, `.hasFilename`, `.hasStem`, `.hasExtension` | part flags |
| `.lexicallyNormal`, `.lexicallyRelative(base)`, `.lexicallyProximate(base)` | lexical operations; `lexicallyNormal` is a property |
| `.replaceExtension(ext)`, `.removeFilename()`, `.append(p)`, `.concat(p)`, `.makePreferred()`, `.clear()` | modifiers; `makePreferred()` uses the separators of the platform |
| `.assign(p)`, `.compare(p)`, `.hash` | assign / compare; equal paths have the same `hash` |
| `.exists`, `.isDirectory`, `.fileSize`, `.lastWriteTime` | queries of the disk (properties) |

## file

| API | Behavior |
|---|---|
| `new file(path[, mode])` | open for reading (`"rb"`, the default), writing with truncation (`"wb"`), exclusive creation (`"wbx"`), or appending (`"ab"`) |
| `.open(path[, mode])` | close the current file and open another using the same modes |
| `.isOpen`, `.pos`, `.size` | state |
| `.seek(offset, origin)` | `0` begin, `1` current, `2` end |
| `.read([length])` | read into an `ArrayBuffer` |
| `.write(value[, length])` | write a string, the bytes of an `ArrayBuffer`, a typed array or a `DataView`, or another object as JSON; return the byte count |
| `.close()` | close the file |

A path with a NUL character is an error: the system would open the file named by the part before it.

`read()` and `write()` return their results directly. With Asio file support (Linux with io_uring, or Windows with IOCP), the calling script suspends during transfers so other scripts on its thread can run. Transfers on other builds, and open, close, seek and metadata operations on all builds, use synchronous I/O.

A missing file throws, for example `Cannot open file "...": No such file or directory`.

## Examples

| Script | Shows |
|---|---|
| [path.voda](fs/path.voda) | parts, flags, replaceExtension/append/concat, lexical operations, queries |
| [file.voda](fs/file.voda) | read, write, append, seek, partial reads, JSON values, error handling |
| [filesystem.voda](fs/filesystem.voda) | directories, status, permissions, iteration, copy with progress, symlinks, rename, removeAll |


# API: net

import {client, server} from `"voda:net:<protocol>"`

Open a client connection or listen for peers. Choose a byte stream, datagrams, HTTP, WebSocket, HTTP/2, QUIC, HTTP/3 or WebTransport.

Each protocol module loads on its first import. A native connection or message received before an import has its normal methods and retains its prototype when the corresponding module is later imported. HTTP, HTTPS, HTTP/2 and HTTP/3 share the `message` constructor within each script.

## Server and client examples

Each script starts a server, exercises it with a client and shuts down. It binds to `127.0.0.1` on an available port. From the installed `docs/net` folder, with `voda` on your path:

```
voda tcp.voda
voda --json '{"host":"::1"}' ws.voda
```

| Module | Example | Shows |
|---|---|---|
| `server.start()` | [serving.voda](net/serving.voda) | Serve HTTP with a task per connection on the pool (bare calls) and with a callback (`Async` forms). |
| `voda:net:tcp` | [tcp.voda](net/tcp.voda) | Echo a line over a TCP byte stream. |
| `voda:net:tls` | [tls.voda](net/tls.voda) | Echo a line over TLS and show the negotiated version and verification result. |
| `voda:net:udp` | [udp.voda](net/udp.voda) | Accept a peer on its first datagram and echo binary data. |
| `voda:net:http` | [http.voda](net/http.voda) | Send two HTTP requests over one connection and return JSON. |
| `sendFile` | [send_file.voda](net/send_file.voda) | Serve files from a folder: content type by name, 404 for a missing file and for a path that leaves the folder, HEAD, cached small files. |
| `voda:net:https` | [https.voda](net/https.voda) | Serve JSON over TLS and make a one-shot HTTPS request. |
| `voda:net:ws` | [ws.voda](net/ws.voda) | Negotiate a subprotocol and echo text and binary messages. |
| `voda:net:wss` | [wss.voda](net/wss.voda) | Echo WebSocket messages over a verified TLS connection. |
| `voda:net:h2`, `voda:net:h2c` | [h2.voda](net/h2.voda) | Make HTTP/2 requests in parallel over TLS, stream a body with trailers, reset a request, stop with a GOAWAY, then the same in cleartext. |
| `voda:net:quic` | [quic.voda](net/quic.voda) | Open a stream per request, receive a one-way stream, echo a datagram and close with an error code. |
| `voda:net:h3` | [h3.voda](net/h3.voda) | Make HTTP/3 requests in parallel, stream a body with trailers, send an HTTP datagram and stop with a GOAWAY. |
| `voda:net:webtransport` | [webtransport.voda](net/webtransport.voda) | Accept a WebTransport session on a path, echo a stream and a datagram, push a one-way stream and close with a code and a reason. |
| `voda:net:grpc` | [grpc.voda](net/grpc.voda), [grpc_speech.voda](net/grpc_speech.voda) | Unary and streaming calls with protobuf messages, metadata, status and deadlines; live audio to Google Speech-to-Text |

## TLS options

The secure modules (TLS, HTTPS, WSS, QUIC, HTTP/3, WebTransport) take these options. A certificate is a `certificate` from `voda:crypto`, or PEM / DER / PKCS#12 as text or bytes.

| Option | Side | Meaning |
|---|---|---|
| `cert` | server | Required. The server certificate, with its key, and its chain (sent after the leaf). |
| `key`, `password` | server | The private key when `cert` has none, and the password of an encrypted key or a PKCS#12 `cert`. |
| `ca` | client | Trust anchors: a certificate, PEM text or bytes, or an array of these. Omitted: the system trust store. |
| `servername` | client | Sent as SNI and checked against the certificate's alternative names. Default: the host connected to. |
| `verify` | client | `true` by default. `false` accepts any certificate; `verified` on the connection says which way it went. |

Options are always an object; any other value except `undefined` and `null` throws. The options are read when the server or client is made: a damaged certificate, a key that does not match, `key` without `cert`, or an empty `ca` array throws there. A connection's `peerCertificate` is the `certificate` the peer sent (without its key), or `null` — a server sees `null`, as clients send none.

```
import {certificate} from "voda:crypto";
const dev = certificate.create({subject: {CN: "localhost"}, altNames: ["localhost", "127.0.0.1", "::1"]});
const listener = new server({cert: dev});                    // https, wss, tls, h2, quic, h3 or webtransport
const conn = await new client({ca: dev}).connectAsync("127.0.0.1", port);
console.log(conn.peerCertificate.subject);                   // "CN=localhost"
```

The TLS, HTTPS, WSS, QUIC and HTTP/3 examples make such a certificate with the helper [tls-options.js](net/tls-options.js). To use your own files, pass their paths with `--json '{"certFile":"cert.pem","keyFile":"key.pem","caFile":"ca.pem"}'`.

## Connection basics

| API | Behavior |
|---|---|
| `server.start(handler, port, host)` | Bind and give every connection to `handler`, a function, task or thread; returns the bound port. See Serving. |
| `server.listen(port, host)` | Bind to a numeric address and return the bound port. Use port `0` for an available port. A port outside 0..65535 throws. The default host is `0.0.0.0`. |
| `server.accept()`, `await server.acceptAsync()` | Wait for a connection, or in UDP for a peer's first datagram. A TCP-based server runs up to 256 TLS, WebSocket and HTTP/2 handshakes at once, so a silent client does not hold up the others; the first one that is done is accepted first. A canceled accept can return `null`. `server.close()` stops listening. |
| `client.connect(host, port)`, `await client.connectAsync(host, port)` | Get a connection. All modules except UDP also accept a URL. Pass an IPv6 address as `"::1"` with a separate port, or put brackets around it in a URL: `http://[::1]:8080/`. URLs are read as by the class `URL`: `http://münchen.de/a b` works. Without a port the one of the scheme counts, for a scheme that the web does not know (`tcp:`, `quic:`) that of the module. A `port` outside 0..65535 is an error. |
| `conn.close()`, `await conn.closeAsync()` | Close the connection, with a shutdown handshake where the protocol supports it. `conn.abort()` closes immediately. |
| `conn.localAddress`, `conn.localPort`, `conn.remoteAddress`, `conn.remotePort` | The two ends of the connection. |
| `conn.protocol`, `conn.id`, `conn.role`, `conn.state`, `conn.isOpen`, `conn.secure`, `conn.bytesIn`, `conn.bytesOut` | What the connection is and how much it has carried. `role` is `"client"` or `"server"`; `secure` is `true` with TLS. |
| `conn.noDelay`, `conn.keepAlive` | TCP-based connections only (TCP, TLS, HTTP, HTTPS, WS, WSS). `noDelay` is `true` by default, so a small write goes out at once instead of waiting up to ~40 ms for the peer's delayed ACK. Set it to `false` to turn Nagle's algorithm back on for a stream of many tiny writes. `keepAlive` turns on TCP keep-alive probes: the peer's system answers them, not its program. It is `true` on the connections of a server, which end about a minute after a client has vanished without closing, and `false` on those of a client. |

Connection timeouts are in milliseconds. Finish a read or write before starting another operation in the same direction on that connection. Send HTTP/1.1 requests one at a time on a reused connection.

## Two ways to call: bare and `Async`

Every method that waits for the network has two names that do the same work with the same arguments, limits and errors:

| Name | Returns | While it waits |
|---|---|---|
| bare: `read()`, `write()`, `respond()` … | the value itself; a failure throws | the calling script is suspended. The other scripts of its thread run, but nothing else of this script does: no other callback, timer or promise reaction. |
| `Async`: `readAsync()`, `writeAsync()`, `respondAsync()` … | a `Promise` of the value; a failure rejects it | the script goes on; `await` it, or run several at once. |

```
// worker.voda - a task per connection: bare calls read top to bottom
export default function (peer) {
    for (let request; (request = peer.read()) !== null; ) {
        peer.respond(200, {path: request.path});
    }
}
```

Use bare calls in a task that serves one connection, and the `Async` forms where one script serves several connections at once (a `start()` callback, `accept()` in a loop) or does several things at once on one connection, such as reading a QUIC stream while writing another. A bare call in a callback works, but holds up the script's other callbacks until it returns.

Because a bare call stops its whole script, two things it waits for must not need that script:

- A client and a server in one script: a bare client call cannot be answered by a `start()` callback or `accept()` loop of the same script, and a bare server call cannot wait for a client of the same script. Use the `Async` forms there, or put one side in a task.
- The script that called `server.start()` with a callback runs every new connection's callback. While it waits in a bare call, their new connections wait too: keep that script free and make the bare calls in the handlers. A task does not need it: its instances start and end while the listening script waits or runs.

The calls that wait: `connect`, `accept`, `close`; `read`, `readLine`, `readUntil`, `write`; `send`, `receive`, `ping`; HTTP `read`, `respond`, `sendFile`, `request`, `upgrade`; QUIC `openStream`, `acceptStream`, `migrate` and a stream's `end`; HTTP/3 `accept`, `open`, `request`, `shutdown`, `receive`, `migrate` and a stream's `readHead`, `readMessage`, `writeHead`, `end`, `writeTrailers`, `sendDatagram`. Each has its `Async` twin. Calls that never wait have one name: `abort()`, a TCP `end()`, `reset()`, `stopSending()`, `setPriority()`, `server.start()`, `server.listen()`, `server.close()` and the properties.

A bare call needs a script running as a coroutine, as every script and task is. When the script is stopped (`task.stop()`, its parent ending) during a bare call, the connection is closed and the call throws `"Script stopped"`.

## Serving: `server.start(handler, port[, host])`

Give the server its handler and it calls it once per connection. A connection lives on the thread of its handler for its whole life and never leaves its script.

```
import {server} from "voda:net:http";
import {task, thread} from "voda:async";

// a function: every connection in this script
const port = new server().start(async peer => {
    for (let request; (request = await peer.readAsync()) !== null; ) {
        await peer.respondAsync(200, {path: request.path});
    }
}, 8080);

// a task: an instance per connection on a pool thread; its default function gets it
new server({maxConnections: 1024}).start(new task("./worker.voda"), 8081);
// a thread: reserve a dedicated worker for each connection
new server({maxConnections: 8}).start(new thread("./worker.voda"), 8082);
```

| Handler | Its code runs | The connection lives |
|---|---|---|
| function or async function | in the listening script, one call per connection | on the listener's thread |
| task | an instance per connection on a pool thread; its default function is called with the connection | on that pool thread: its socket, TLS, parser and timers |
| thread | the same handler API on a dedicated OS worker | on the dedicated worker, which remains reserved until the transport is gone |

- `start()` binds, starts accepting and returns the bound port, like `listen()`. It throws a `TypeError` for any handler other than a function, task or thread, or if the server is already started or listening. A UDP server runs its handlers on its own thread and accepts only a function.
- A TCP, TLS, HTTP, HTTPS, WS or WSS connection for a task is accepted on the listener's thread and moves to the task's thread before any I/O. Its TLS or WebSocket handshake runs there, so the listener's thread only accepts. A failed handshake ends only that peer.
- A QUIC, HTTP/3 or WebTransport connection for a task is made on the task's thread when the client's first packet arrives: its TLS handshake, streams, timers and, for HTTP/3 and WebTransport, the HTTP/3 session and the CONNECT run there. On Linux it then opens a UDP socket of its own on that thread, on the server's address and port and connected to the client, so the kernel delivers that client's packets to it directly: everything of the connection runs on one thread. The listener's thread sees only the client's first packets, and passes on any that still arrive there (a client that changed its address). The server's socket uses `SO_REUSEPORT` for this. On other systems the listener reads every packet and passes it on.
- The handler owns its connection. When it returns, throws or rejects (or the task instance ends), the connection is closed if it is still open. Do not keep it for later.
- A handler that throws or rejects is reported as an unhandled promise rejection of the listening script; the server keeps serving. A handler instance stopped with its task (`task.stop()`) is not reported.
- A task's instance of a TCP, TLS, HTTP, HTTPS, WS or WSS server starts on its own thread as soon as the handshake there is done; for QUIC, HTTP/3 and WebTransport it is started from the listener's thread. Its slot of `maxConnections` is free as soon as it ends. Neither needs the listening script's JS: that script can be busy or waiting in a bare call. `task.running` counts a handler instance a moment after it has started. Messages the instance posted still reach the script before the instance counts as ended in `task.running`.
- Pass `maxConnections` to `new server({maxConnections: 1024})` to set the limit from accept until the handler ends. The default is 256, or 10000 for QUIC, HTTP/3 and WebTransport, where it also limits the live connections. At the limit a TCP-based server stops accepting and new clients wait in the OS backlog; QUIC refuses them. A TCP, TLS, WS or WSS client that is connected but quiet keeps its place: set a `timeout` if your clients have to talk.
- `server.close()` stops accepting and closes connections still in their handshake. Handlers that run finish; the script ends once they have. `accept()` cannot be used on a started server.
- A connection cannot leave its script: `task.start(conn)`, `post()`, `sendAsync()`, `structuredClone()` and transfer lists throw a `DataCloneError`.
- A handler instance reports back with messages: its `parent.post(value)` and `parent.sendAsync(value)` arrive at the task's `onmessage(value)`, with no instance object as its second argument.

## Reading and writing

Every HTTP, WebSocket and WebTransport client sends `User-Agent: voda`, and every server answers with `Server: voda`. Set the header yourself to send another name; WebSocket servers and WebTransport have no option for it and always send `voda`.

- **TCP and TLS:** `read()` returns bytes as an `ArrayBuffer`. Use `readLine()` for newline-delimited text or `readUntil(delimiter)` for another delimiter. Reads return `null` at end of stream. `write(data)` sends bytes or text.
- **UDP:** `send(data)` and `receive()` send or receive one datagram. Received datagrams are `ArrayBuffer`s. A listener tracks up to 1024 peers and uses an 8 MiB budget for queued datagrams. The `dropped` property counts drops for a tracked peer.
- **HTTP and HTTPS:** The server uses `read()` and `respond(status, body, headers)`. The client can use `request(url, options)` for one request, or `connect()` and then `conn.request(options)` to reuse the connection. A `respond()`, `sendFile()`, `request()` or `upgrade()` whose header values, reason, target or authority hold a CR, LF or other control character (a tab is fine), whose method or header names are not HTTP tokens, whose header name or value is larger than 64 KiB, or whose status is not 0 or 100–999, rejects with `Invalid argument` before anything is sent, so a value from a visitor cannot add a header or a second response, and the connection stays usable. The body sets the length of a request: `Content-Length` and `Transfer-Encoding` in `headers` are dropped. `request(url, options)` follows up to `options.redirects` redirects (301, 302, 303, 307, 308; default 5). A 303, or a 301 or 302 after a `POST`, repeats the request as a `GET` without the body and its `Content-Type`, `Content-Encoding`, `Content-Language` and `Content-Location`; a `HEAD` stays a `HEAD`. A redirect to another scheme, host or port drops `Authorization`, `Proxy-Authorization`, `Cookie` and `Host`. A client skips interim (1xx) responses. `request(url, options)` rejects when nothing moves for the `timeout` of the client, 30000 ms unless you set it. `0` waits forever once it is connected; connecting still ends after 30000 ms. The `timeout` of a server is 30000 ms unless you set it, so silent clients cannot hold all of `maxConnections`; `0` waits forever. A response of any size is sent as long as the client takes 64 KiB of it within this time. When it passes before a request starts, `read()` returns `null`; within a request it rejects. After a request that `read()` refused, like one over `bodyLimit`, you can still `respond()`, with `Connection: close`, and the next `read()` returns `null`. A client connection closes after a response it refused.
- **WS and WSS:** `send(data)` sends strings as text and buffers as binary. `receive()` returns a string, an `ArrayBuffer`, or `null` after close. `messageMax` is the incoming message-size limit; zero means unlimited. A nonzero limit above the platform's byte range is capped at that range for reading. A client whose `protocol` or `headers` values hold a CR, LF or other control character (a tab is fine) or are larger than 64 KiB, or whose header names are not HTTP tokens, rejects `connect()` with `Invalid argument` before the upgrade request is sent.

Byte limits for stream and datagram reads, plus queue and QPACK counts, must fit the platform's supported integer range. An out-of-range value is an error.

## QUIC

import {client, server, connection, stream} from `"voda:net:quic"`

QUIC (RFC 9000) over UDP, with TLS 1.3 always on. One connection carries many independent streams, so a lost packet delays only its own stream. It also carries unreliable datagrams (RFC 9221). The transport is ngtcp2 with BoringSSL. A server needs a certificate. Both sides agree on an ALPN protocol, `"voda"` unless you set one.

### Options

| Option | Side | Meaning |
|---|---|---|
| `cert`, `key`, `password` | server | As in TLS options; `cert` is required. |
| `ca`, `servername`, `verify` | client | As in TLS options. |
| `alpn` | both | A protocol name or an array in preference order. Default `"voda"`. The server picks its first protocol the client offers. With none in common, the handshake fails. |
| `timeout` | both | Milliseconds a pending call waits without progress before it rejects with "timed out". The connection stays open. `0` (default) waits forever. |
| `idleTimeout` | both | Milliseconds of silence that end the connection, default 30000. The smaller of both sides' values applies. `0` means none. |
| `handshakeTimeout` | both | Milliseconds the handshake may take, default 10000. The client shares this budget across address attempts after DNS resolution. `0` disables the handshake deadline. |
| `keepAlive` | both | Send a PING after this many idle milliseconds. `0` (default) never does. |
| `maxStreams`, `maxStreamsBidi`, `maxStreamsUni` | both | Streams the peer may have open at once, default 100 of each type. More are granted as streams finish and are accepted. A stream that the peer reset keeps its place until the script drops it, so resets cannot start more work than this limit. |
| `maxStreamData`, `maxData` | both | Receive window of a stream (default 1 MiB) and of the connection (default 16 MiB). Each window may grow to 4× its size. Must be more than 0. |
| `sendBuffer` | both | Bytes a stream buffers before `write()` waits, default 1 MiB. |
| `datagrams`, `datagramQueue` | both | Accept datagrams (default `true`), and how many received ones are kept until read (default 1024, more are dropped). |
| `congestion` | both | `"cubic"` (default), `"reno"` or `"bbr"`. Anything else throws. |
| `retry` | server | Validate client addresses with a Retry packet first. This costs one round trip and protects against spoofed sources. Default `false`. |
| `maxConnections` | server | Live connections, default 10000. Past it, new clients are refused and `connect()` rejects with "refused". |

### server and client

| API | Behavior |
|---|---|
| `new server(options)` | A listener. `listen(port, host)`, `port`, `address` and `listening` work as for the other modules. |
| `await server.accept()` | The next connection whose handshake completed. Failed handshakes never appear. Returns `null` once the server is closed. |
| `server.close()` | Stop accepting and abort handshakes still in progress. Accepted connections keep running on the socket until they end. |
| `new client(options)` | Keeps the TLS session ticket of each host, so later connections to it resume (`resumed`). |
| `await client.connect(host, port)` `await client.connect("quic://host:port")` | A connection once the handshake completed. Default port 443. If a socket reports an unreachable or refused address, the client tries the next resolved address with the same TLS name. Certificate, name and ALPN failures, handshake timeouts, and refusals sent by the QUIC peer end the connect call. |

### connection

Everything a connection has in the other modules: `protocol` (`"quic"`), `id`, `role`, `state`, `isOpen`, `secure`, `owner`, the addresses and ports, `bytesIn`, `bytesOut`, `timeout` (read and write), `abort()`. It also has the TLS properties `tlsVersion`, `cipher`, `serverName`, `alpn`, `verified`, `resumed` and `peerCertificate`, plus:

| API | Behavior |
|---|---|
| `await conn.openStream([type])` | A new stream: `"bidi"` (default, also `"bidirectional"`) or `"uni"` (`"unidirectional"`), which can only be written. Waits while the peer's stream limit is reached. Rejects on another type, or once the connection is closed. |
| `await conn.acceptStream()` | The next stream the peer opened, in order. Returns `null` once the connection is closed. |
| `conn.streamsLeft([type])` | Streams of that type that can be opened now. Throws on another type. |
| `conn.openStreams` | Streams not finished yet, in both directions. |
| `await conn.send(data)` | One datagram. It is not resent if lost, and may arrive out of order. Rejects when longer than `maxDatagram` ("too long") or when datagrams are off ("not supported"). |
| `await conn.receive()` | The next datagram as an `ArrayBuffer`, `null` once closed. `dropped` counts those dropped because the queue was full. |
| `conn.maxDatagram`, `conn.datagrams` | The largest datagram that fits a packet, and whether both sides accept datagrams. |
| `await conn.close([code[, reason]])` | Send CONNECTION_CLOSE with an application error code (default 0, no error) and a reason text. Pending calls end. The connection drains a few round trips in the background. A negative code rejects. |
| `conn.closeError` | After the end, `{code, application, reason}` of the CONNECTION_CLOSE sent or received; `{code: 0}` after an idle timeout or `abort()`. `null` while open. On the peer, a non-zero code makes stream reads reject with "closed the connection with an error". Code 0 ends them with `null`. |
| `await conn.migrate([address[, port]])` | Client only: move to a new local socket, for example after a network change. The server follows by connection ID. Waits for the handshake to be confirmed. Rejects with "not supported" on a server, or when the server disallows migration. |
| `conn.version`, `conn.earlyData` | The QUIC version (1). Whether 0-RTT data was accepted (always `false`: 0-RTT is not offered). |
| `conn.idleTimeout`, `conn.keepAlive` | The negotiated idle timeout in milliseconds. The keep-alive interval, which you can set at any time; `0` turns it off. |
| `conn.stats` | `{latestRtt, minRtt, smoothedRtt, rttVar}` in milliseconds, plus `cwnd`, `bytesInFlight`, `packetsSent`, `packetsReceived` and `packetsLost`. |

### stream

A stream has the common connection properties and the TLS properties of its connection. It reads and writes like a TCP connection:

| API | Behavior |
|---|---|
| `read([max])`, `readLine([max])`, `readUntil(delimiter[, max])` | As for TCP. `null` at the peer's end of stream. Rejects with "reset the stream" when the peer reset it. On a stream that can only be written, rejects with "can not be used that way". |
| `await write(data)` | Queue the bytes. Resolves with their count while the stream's send buffer has room, otherwise waits for flow control. Rejects with "stopped reading" after the peer's STOP_SENDING. |
| `await end()` | Send the FIN once everything before it is sent. The stream still reads. Calling it again is fine; writing afterwards rejects. |
| `await close()` | End sending (FIN) and stop reading. `abort()` resets both directions now; a pending read gives `null`. |
| `reset([code])`, `stopSending([code])` | Abandon sending (RESET_STREAM) or reading (STOP_SENDING) with an application error code (default 0). A negative code throws. |
| `streamId`, `type`, `localInitiated` | The QUIC stream ID, `"bidi"` or `"uni"`, and whether this side opened it. |
| `peerError` | The code of the peer's RESET_STREAM or STOP_SENDING, `null` if none came. |

A stream whose object is garbage collected without `end()` or `close()` is reset, so the peer does not wait for it. Keep a reference to every stream you still use. A connection and its streams stay in their script; for a task per connection use `server.start(task)`.

## HTTP/3

import {client, server, connection, stream, message, datagram} from `"voda:net:h3"`

HTTP/3 (RFC 9114) over QUIC, with nghttp3 and QPACK header compression. Each request has a QUIC stream of its own, so many run at once on one connection and a lost packet delays only its own request. A connection also carries HTTP datagrams (RFC 9297) and request priorities (RFC 9218). ALPN is `"h3"`.

### Options

All QUIC options apply, with `alpn` defaulting to `"h3"`. These are added:

| Option | Side | Meaning |
|---|---|---|
| `timeout` | both | Milliseconds a pending call (`accept()`, `readHead()`, `read()`, `write()` and the rest) waits without progress on the connection before it rejects with "timed out". The connection stays open. `0` (default) waits forever. |
| `bodyLimit` | both | Largest body a request or response may have, default 64 MiB; the head has its own limit. Each stream can raise or lower it with `stream.bodyLimit` before reading the body. A negative value throws. |
| `maxFieldSectionSize` | both | Largest header block accepted, decoded, default 65536 bytes. The peer learns it from SETTINGS. A larger head fails its request with "Message too long". |
| `qpackTableCapacity`, `qpackBlockedStreams` | both | QPACK dynamic table size the peer may use, default 4096 bytes, and how many streams may wait for it, default 100. |
| `extendedConnect` | server | Announce extended CONNECT (RFC 9220) in SETTINGS. Default `false`. |

### server and client

| API | Behavior |
|---|---|
| `new server(options)` | A listener; needs `cert` (TLS options). `listen(port, host)`, `port`, `address`, `listening` and `close()` work as for QUIC. |
| `await server.accept()` | The next connection whose handshake and HTTP/3 setup completed. A connection that fails either never appears. Returns `null` once the server is closed. |
| `new client(options)` | Resumes TLS sessions per host, like the QUIC client. |
| `await client.connect(host[, port])` `await client.connect("https://host:port/")` | A connection ready for requests. The default port is 443. A URL may use `https://` or `h3://`; anything else rejects. The authority of requests defaults to the host and port connected to. A peer that does not speak `"h3"` fails the handshake. |

### connection

A connection has the common properties, the TLS properties and the QUIC `version`, `idleTimeout`, `keepAlive`, `stats`, `closeError`, `maxDatagram`, `datagrams` and `migrate()`. Its `protocol` is `"h3"`. Its QUIC streams belong to HTTP/3, so it has no `openStream()` or `acceptStream()`. Use these instead:

| API | Behavior |
|---|---|
| `await conn.request(options)` | Client only: send one request and resolve with the whole response `message`. Options: `method` (default `"GET"`), `path` or `target` (default `"/"`), `authority`, `scheme`, `headers` (`{name: value}`) and `body`: a string, an `ArrayBuffer`, a typed array, or an object sent as JSON. A body without `content-type` gets one that fits it, and a request without `user-agent` sends `voda`. Rejects with "the peer rejected the request", "the peer cancelled the request", or "the peer is going away" when the server's GOAWAY came first. |
| `await conn.open()` | Client only: a new request `stream`, to write the request yourself. Waits while the server allows no more requests. Rejects with "the peer is going away" after a GOAWAY, and with "not supported" on a server. |
| `await conn.accept()` | Server only: the next request `stream`, once its head has arrived. Returns `null` once the connection has ended. Rejects with "not supported" on a client. |
| `conn.requests` | Requests opened or accepted on this connection. |
| `await conn.shutdown()` | Graceful stop: send GOAWAY, so the peer opens no new requests. Requests already under way finish. Resolves once they are done and the connection is closed with H3_NO_ERROR. |
| `await conn.close([code[, reason]])` | Close now with an HTTP/3 error code, default `0x100` (H3_NO_ERROR), and a reason text. Requests still under way end. `abort()` closes without a CONNECTION_CLOSE. |
| `await conn.receive()` | The next HTTP datagram as a `datagram` object, `null` once the connection ended. |
| `conn.peerMaxFieldSectionSize`, `conn.extendedConnect` | From the peer's SETTINGS: the largest header block it takes, and whether it allows extended CONNECT. |

### stream

A request and its response. On the server it carries the request in and the response out; on the client the other way round. A stream has the common and TLS properties, `streamId` and `peerError`. Write a message as a head, then the body, then optional trailers; read it the same way.

| API | Behavior |
|---|---|
| `await readHead()` | The head of the incoming message as a `message` without a body: `status` for a response; `method`, `target`, `path`, `query` and `authority` for a request; `headers` and `header(name)`. Interim 1xx responses are skipped. `null` when no head comes. |
| `read([max])`, `readLine([max])`, `readUntil(delimiter[, max])` | The body, after `readHead()`, as for TCP: `null` at its end. Before the head they reject with "out of order". Past the body limit they reject with "Message too long", and a server tells the client to stop sending (H3_EXCESSIVE_LOAD). Bytes that arrived before the stream closed can still be read. |
| `await readMessage()` | The head and the whole body as one `message`. A body that the end of the connection cuts off rejects, also when the peer sent no `contentLength`. |
| `bodyDone`, `trailers`, `bodyLimit` | Whether the whole body has been read; the trailer fields received, as `{name: value}`, once it has; and this stream's body limit, which you can set. |
| `await writeHead(head)` | Send the head. A response takes `{status, headers, contentLength}`; `status` must be 100–599 or it rejects with "Invalid argument". A request takes `{method, path, authority, scheme, headers, contentLength}`. A final response without a `server` header and a request without `user-agent` send `voda`. A second head rejects with "out of order". A head that the peer could not read rejects with "Message too long", and the stream stays usable: over HTTP/3 a field name longer than 160 bytes or a value longer than 40 KiB, over HTTP/2 a head of more than 64 KiB. |
| `await write(data)`, `await end([data])` | Body bytes. `end()` sends the last ones and finishes the message. Writing a body after a 204 or 304 status, a HEAD request's response or the trailers rejects. |
| `await writeTrailers(headers)` | Send trailer fields and finish the message. The limits of a head apply. |
| `await respond(status[, body[, headers]])` | Server: a whole response in one call, the body as for `request()`. The `server` header is `voda` unless given. |
| `await sendFile(path[, status[, headers]])` | Server: a response whose body is a file, read in chunks. The content type comes from the file name unless given. Resolves with the bytes sent. The path is opened as given: refuse a request path with a `..` segment, or use folder limits. With folder limits the file must be in `data` or `shared` of the script that calls. A missing file rejects before anything is sent, so you can still answer with an error status. On Linux a plain `http` connection sends the file with `sendfile(2)`: the kernel copies it to the socket, with no buffer and no copy through the script's process, and the other connections of the thread get their turn after every 2 MiB. Otherwise (`https`, HTTP/3, other systems) the file is read asynchronously (io_uring on Linux, IOCP on Windows) in 64 KiB chunks, the next chunk while the last one is written; small chunks keep the buffers of many connections in the CPU cache. A directory rejects like a missing file. A response to `HEAD`, 204 or 304 carries the length and no bytes, and resolves with 0. When the script runs with `script.options.is_cached` (the `voda` app does), a file of up to 8 KiB is kept in a process-wide cache after it is first sent (up to 1024 files, the least used replaced) and later sends of the same path, as written, come from memory: a change on disk shows only after `script.flush(true)`. |
| `await sendDatagram(data)` | An HTTP datagram tied to this request. It is not resent if lost. Waits for the peer's SETTINGS. Rejects with "not supported" if the peer does not take datagrams. |
| `urgency`, `incremental`, `setPriority(urgency[, incremental])` | The request's priority: urgency 0 (highest) to 7, default 3, and whether its response may be interleaved with others. On a client, set it before `writeHead()` to send it as a `priority` field. On a server, it changes how the response is scheduled. An urgency outside 0..7 throws. |
| `reset([code])`, `stopSending([code])`, `abort()` | Abandon sending, reading, or both, with an HTTP/3 error code. `abort()` uses H3_REQUEST_CANCELLED (`0x10c`), and the peer's reads reject with "the peer cancelled the request". `peerError` holds the code the peer used. |

End every request, also when its handler fails: the client waits until the server answers or resets the stream. A stream that nothing holds any more is reset, but the variable of an `accept()` loop holds the last one until the next request comes:

```
for (let stream; (stream = await conn.acceptAsync()) !== null; ) {
    answer(stream).catch(ex => {
        console.error(ex.message);
        stream.reset(0x102);        // H3_INTERNAL_ERROR; HTTP/2: 0x2
    });
}
```

### message and datagram

A `message` is the HTTP message object of `voda:net:http`, with `version` `"3.0"`: `status` or `method`/`path`, `headers`, `header(name)`, `body` (`ArrayBuffer`), `text`, `json` and `size`. `json` throws for a body that is not JSON, and a `RangeError` for objects and arrays nested deeper than 1000 levels. A client may send its cookies in several `cookie` fields; they are one here, joined with `"; "`. A `datagram` has `streamId` (the request it belongs to), `data` (`ArrayBuffer`), `text` and `size`.

A connection and its request streams stay in their script; for a task per connection use `server.start(task)`.

## HTTP/2

import {client, server, connection, stream, message} from `"voda:net:h2"`  import {client, server, connection, stream, message} from `"voda:net:h2c"`

HTTP/2 (RFC 9113) with nghttp2 and HPACK header compression. Many requests run at once on one TCP connection, each on a stream of its own. `voda:net:h2` runs over TLS and needs ALPN `"h2"` from the peer; `voda:net:h2c` runs in cleartext with prior knowledge: the client starts with the HTTP/2 preface, without an HTTP/1.1 `Upgrade`. Both modules share the `connection`, `stream` and `message` classes. The API is the one of HTTP/3, without datagrams, priorities and migration.

Flow control follows the reader: a request's body is taken from the peer only as fast as `read()` consumes it. A body nobody reads holds back its sender once `streamWindow` bytes are buffered, without stopping the other requests until the connection's window, `connectionWindow`, is full. A body write completes once its bytes are on the socket.

### Options

The TLS options apply to `voda:net:h2`. Both modules add:

| Option | Side | Meaning |
|---|---|---|
| `timeout` | both | Milliseconds a pending call (`accept()`, `readHead()`, `read()`, `write()` and the rest) waits without progress on the connection before it rejects with "timed out". The connection stays open. It also limits the TCP connect and the TLS handshake. `0` (default) waits forever, but a server still closes a client that sends no request within 30 seconds; after its first request a client can stay quiet. |
| `bodyLimit` | both | Largest body a request or response may have, default 64 MiB; the head has its own limit. Each stream can raise or lower it with `stream.bodyLimit` before reading the body. A negative value throws. |
| `maxHeaderListSize` | both | Largest header block accepted, decoded, default 65536 bytes. The peer learns it from SETTINGS. A larger head fails its request with "Message too long". |
| `maxConcurrentStreams` | both | Requests the peer may have open at once, default 100. A client's requests over the server's limit wait until earlier ones finish. |
| `streamWindow` | both | Bytes of a body the peer may send before it is read, default 1 MiB; 1 to 2147483647. |
| `connectionWindow` | both | Unread body bytes of all requests together, default 16 MiB; 1 to 2147483647. |
| `maxFrameSize` | both | Largest frame the peer may send, default 16384; 16384 to 16777215. |
| `headerTableSize` | both | HPACK dynamic table the peer may use, default 4096 bytes. |

A value out of its range throws when the server or client is made.

### server and client

| API | Behavior |
|---|---|
| `new server(options)` | A listener. `voda:net:h2` needs `cert` (TLS options). `listen(port, host)`, `start(handler, port, host)` (with a function, task or thread, see serving), `port`, `address`, `listening` and `close()` work as for TCP. |
| `await server.accept()` | The next connection whose handshake and HTTP/2 setup completed; a connection that fails either never appears. Returns `null` once the server is closed. |
| `new client(options)` | A client; it keeps a TLS context per host. |
| `await client.connect(host[, port])` `await client.connect("https://host:port/")` | A connection ready for requests. The default port is 443 for `h2` and 80 for `h2c`. The scheme of a URL is not checked (`https://`, `h2://`, `http://`, `h2c://`); the module decides. The authority of requests defaults to the host and port connected to. A TLS peer that does not offer `"h2"` rejects with "the peer does not speak HTTP/2". |

### connection

A connection has the common properties, `noDelay` and `keepAlive` of TCP, and the TLS properties (empty for `h2c`). Its `protocol` is `"h2"` or `"h2c"`. Its bytes belong to HTTP/2, so it has no `read()` or `write()`:

| API | Behavior |
|---|---|
| `await conn.request(options)` | Client only: send one request and resolve with the whole response `message`. The options are those of HTTP/3: `method`, `path` or `target`, `authority`, `scheme`, `headers` (`user-agent` is `voda` unless given) and `body`. Rejects with "the peer rejected the request" (REFUSED_STREAM), "the peer cancelled the request" (CANCEL), "the peer reset the stream" (another code), or "the peer is going away" when the server's GOAWAY came first. |
| `await conn.open()` | Client only: a new request `stream`, to write the request yourself. Its `streamId` is `-1` until its head is written. Rejects with "the peer is going away" after a GOAWAY, and with "not supported" on a server. |
| `await conn.accept()` | Server only: the next request `stream`, once its head has arrived. Returns `null` once the connection has ended or after `shutdown()`. Rejects with "not supported" on a client. |
| `conn.requests` | Requests opened or accepted on this connection. |
| `await conn.shutdown()` | Graceful stop: send GOAWAY, so the peer opens no new requests; requests not accepted yet are refused. Requests already under way finish. Resolves once they are done and the connection is closed. |
| `await conn.close()` | Close now: GOAWAY with NO_ERROR, then the TCP or TLS close. Requests still under way end. `abort()` closes the socket at once. |
| `conn.peerMaxConcurrentStreams`, `conn.peerMaxHeaderListSize` | From the peer's SETTINGS: how many requests it allows at once, and the largest header block it takes (`0`: no limit given). |

### stream

A request and its response, used as on HTTP/3: `readHead()`, `read()`, `readLine()`, `readUntil()`, `readMessage()`, `bodyDone`, `trailers`, `bodyLimit`, `writeHead()`, `write()`, `end()`, `writeTrailers()`, `respond()` and `sendFile()` behave the same. Fields of HTTP/1 connections (`connection`, `transfer-encoding`, `upgrade`, `keep-alive`, `host`) are not sent: a `host` field becomes the authority. These differ:

| API | Behavior |
|---|---|
| `streamId`, `localInitiated` | The HTTP/2 stream id (odd, from 1; `-1` for a client's request before its head), and whether this side opened it. |
| `reset([code])` | Abandon the request with RST_STREAM and an HTTP/2 error code, default CANCEL (`0x8`); a code over `0xffffffff` throws. `abort()` is `reset()`. The peer's calls reject with "the peer cancelled the request" (CANCEL), "the peer rejected the request" (REFUSED_STREAM, `0x7`) or "the peer reset the stream". |
| `peerError` | The code of the peer's RST_STREAM, `null` when it sent none. |
| `close()` | Finish the message once everything before it is written; without a head, abandon the request. A server stream let go after its response while the request body is still arriving stops the rest of the upload with RST_STREAM NO_ERROR (RFC 9113 8.1); one let go before its message is complete is reset with CANCEL. |

A `message` has `version` `"2.0"`. A connection and its request streams stay in their script; for a task per connection use `server.start(task)`.

## WebTransport

import {client, server, connection, stream} from `"voda:net:webtransport"`

WebTransport over HTTP/3: what browsers open with `new WebTransport(url)`. A session starts with an extended CONNECT request on a URL, then carries bidirectional and unidirectional streams and unreliable datagrams, like a QUIC connection, but across an origin check and through HTTP/3 servers and proxies. Two versions are spoken: `"draft-07"` (draft-ietf-webtrans-http3-07) and `"draft-02"`, the one older browsers use. A client offers what it speaks, the server answers with one of them, and the client prefers draft-07 when the server announces it.

A QUIC connection carries one session. A second CONNECT on the same connection is answered with 429. Browsers open a connection per session unless they pool, which they do only when asked to.

### Options

All QUIC and HTTP/3 options apply, with `alpn` `"h3"` and extended CONNECT always on. These are added:

| Option | Side | Meaning |
|---|---|---|
| `versions` | both | The versions spoken, an array of `"draft-07"` and `"draft-02"`. Default both. Another name throws. |
| `path` | server | The path sessions are accepted on, without the query: default `"/"`. A CONNECT to another path gets 404. `""` accepts any path. |
| `origins` | server | The `Origin` values allowed, for example `["https://app.example"]`. A CONNECT with another origin gets 403. A request without `Origin` (not from a browser) passes. Default: any. |
| `origin` | client | The `Origin` header to send. Default none. |
| `bufferedStreams` | both | Streams of the peer kept while the session is still being set up, default 16. Streams past it are refused with WEBTRANSPORT_BUFFERED_STREAM_REJECTED. |
| `timeout` | both | Milliseconds `acceptStream()` waits before it rejects with "timed out"; the session stays open. On a server it is also how long a connection may take to send its CONNECT; `0` (default) uses `handshakeTimeout` for that. |

A server answers a CONNECT that is not WebTransport (no `:protocol` `webtransport`, not `https`, no authority) with 400, and plain HTTP/3 requests with 404. None of these reach `accept()`.

### server and client

| API | Behavior |
|---|---|
| `new server(options)` | A listener; needs `cert` (TLS options). `listen(port, host)`, `port`, `address`, `listening`, `close()` and `start()` work as for QUIC. |
| `await server.accept()` | The next established session: QUIC handshake, HTTP/3 SETTINGS and the CONNECT all done and answered with 200. Connections that fail or are rejected never appear, and a slow one does not hold up the others. Returns `null` once the server is closed. |
| `new client(options)` | Resumes TLS sessions per host, like the QUIC client. |
| `await client.connect("https://host:port/path?query")` | An established session. Default port 443. Rejects with "the session was rejected" when the server answers the CONNECT with a status other than 200, and with "the peer speaks no WebTransport version in common" when the server's SETTINGS allow no version of `versions`. |

### connection

A session has what a QUIC connection has: `openStream()`, `acceptStream()`, `streamsLeft()`, `openStreams`, `send()`, `receive()`, `maxDatagram`, `datagrams`, `dropped`, the TLS properties, `version`, `idleTimeout`, `keepAlive`, `stats`, `closeError` and `migrate()`. Its `protocol` is `"webtransport"`; `maxDatagram` leaves room for the session's id in each datagram. Also:

| API | Behavior |
|---|---|
| `conn.protocolVersion` | `"draft-07"` or `"draft-02"`. |
| `conn.path`, `conn.authority`, `conn.origin` | The CONNECT's path with its query, its authority, and its `Origin` (`""` when none was sent). |
| `await conn.close([code[, reason]])` | Close the session with a 32 bit application code (default 0) and a reason of up to 1024 bytes (longer ones are cut at a character boundary). Sends CLOSE_WEBTRANSPORT_SESSION, waits up to 2 seconds for the peer to end the CONNECT stream, then closes the QUIC connection. A code above `0xffffffff` or negative rejects. |
| `conn.closeCode`, `conn.closeReason` | After the end, the code and reason of the close sent or received. `closeCode` is `0` when the peer ended the CONNECT stream without them, and `null` while open or when the connection was lost (`abort()`, idle timeout). |
| `await conn.drain()` | Ask the peer to finish up (DRAIN_WEBTRANSPORT_SESSION), keeping the session open. draft-07 only: on draft-02 it rejects with "not supported". |
| `conn.draining` | Whether the peer asked this side to drain, or sent GOAWAY. |

When the session ends, `acceptStream()` and `receive()` return `null`, and `openStream()` and `send()` reject with "the session is closed".

### stream

A WebTransport stream works like a QUIC stream: `read()`, `readLine()`, `readUntil()`, `write()`, `end()`, `close()`, `abort()`, `streamId`, `type` and `localInitiated`. Its error codes are WebTransport application codes, 32 bits:

| API | Behavior |
|---|---|
| `reset([code])`, `stopSending([code])` | Abandon sending or reading with a code of 0 to `0xffffffff` (default 0). It goes out mapped into the HTTP/3 range reserved for WebTransport. A larger or negative code throws. |
| `peerError` | The code of the peer's RESET_STREAM or STOP_SENDING, mapped back; `null` if none came or it was not a WebTransport code. |

A read on a stream whose session the peer has closed rejects with "the session of the stream is gone". A session and its streams stay in their script; for a task per session use `server.start(task)`.

## gRPC

import {channel, service, schema, serviceAccount, status, GrpcError} from `"voda:net:grpc"`

gRPC calls on the connections of HTTP/2: a `channel` makes calls on a client connection, a `service` takes them on a server connection. Connecting, TLS, listening, `server.start(task)` and shutting down stay with `voda:net:h2` (TLS) and `voda:net:h2c` (cleartext). Messages are plain objects when there is a schema, and bytes otherwise. The calls that wait have a bare and an `Async` name (both styles).

```
import {client} from "voda:net:h2";
import {file} from "voda:fs";
import {channel, schema} from "voda:net:grpc";

const conn = await new client().connectAsync("greeter.example.com", 443);
const greeter = new channel(conn, {schema: new schema(new file("grpc.pb").read()), timeout: 5000});
const reply = await greeter.unaryAsync("/demo.Greeter/Hello", {name: "Ada"});
```

### channel

| Member | Description |
|---|---|
| `new channel(conn, options)` | For calls on `conn`, a client connection of `voda:net:h2` or `voda:net:h2c`. Options: `schema`; `metadata`, sent with every call; `timeout`, the deadline of every call in milliseconds, none by default; `credentials`, a function without arguments that returns metadata, called for each call, only over TLS; `maxMessageSize`, the largest message to receive, 4 MiB by default. |
| `await ch.unary(path, message[, options])` | One request, one response: resolves with the response message. `path` is `"/package.Service/Method"`. `options` are `metadata` and `timeout` for this call. |
| `await ch.open(path[, options])` | Starts a call and resolves with it: for the streaming kinds, and for the metadata of a unary call. The same `options`. |
| `ch.connection` | The connection. |

Many calls run at once on one channel; those over the peer's limit of concurrent streams wait for earlier ones. A channel does not connect again: when its connection is gone, calls fail with `UNAVAILABLE`, and the script makes a new connection and channel.

### The client's call

| Member | Description |
|---|---|
| `await call.write(message)` | Send a message. Resolves once it is written, so a slow server slows the sender down. Rejects once the call has ended; `read()` then tells the status. |
| `await call.end([message])` | No more messages, after a last one when it is given. |
| `await call.read()` | The next message, or `null` once the call has ended with OK. Throws a `GrpcError` for any other status. One read at a time. Read to the end to learn the status. |
| `call.cancel()` | Give up the call: both sides see `CANCELLED`. A server closes a connection that cancels too often, as a protection against floods: with voda, after a burst of 1000 and then more than 33 each second. Expired deadlines count too. |
| `call.metadata`, `call.trailers` | The metadata at the start of the response, there after the first `read()`, and at its end, there once the call has ended. |
| `call.status`, `call.method` | The status code, `undefined` while the call runs; the path of the method. |

### service and the server's call

```
listener.start(async conn => {
    const calls = new service(conn, {schema: types});
    for (let call; (call = await calls.acceptAsync()) !== null; ) {
        answer(call)                                            // many at once
            .catch(() => call.finishAsync(status.INTERNAL))     // a failed call must end too
            .catch(() => {});                                   // it has ended already
    }
}, 8443);

async function answer(call) {
    const {name} = await call.readAsync();
    await call.writeAsync({text: `Hello, ${name}`});
    await call.finishAsync();
}
```

| Member | Description |
|---|---|
| `new service(conn, options)` | For calls from `conn`, a server connection. Options: `schema` and `maxMessageSize`, as for a channel. |
| `await srv.accept()` | The next call, or `null` once the connection has ended. Requests that are not gRPC are answered with 405 or 415, methods the schema does not have with `UNIMPLEMENTED`. |
| `call.method`, `call.metadata` | The path of the method and the metadata of the client. |
| `call.deadline` | When the client gives up, comparable with `Date.now()`; `undefined` without a deadline. The call is cancelled shortly after, and `read()` throws `DEADLINE_EXCEEDED`. |
| `await call.read()` | The next message, or `null` once the client has sent its last. Throws a `GrpcError` when the client cancelled, the deadline is over, or the message is broken or too large; in the last two cases `finish()` can still answer. |
| `await call.start([metadata])` | Send the start of the response, with metadata. The first `write()` or `finish()` does it otherwise. |
| `await call.write(message)` | Send a message. |
| `await call.finish([code, message, metadata])` | End the call with a status, OK by default. Every call needs it: without it the client waits until its deadline. |
| `call.cancel()`, `call.status` | As on the client. |

### schema and messages

A `schema` has the message types and services of a descriptor file, which [protoc](https://protobuf.dev/downloads/) makes from `.proto` files, once:

```
protoc --include_imports --descriptor_set_out=grpc.pb grpc.proto
```

| Member | Description |
|---|---|
| `new schema(bytes)` | Load a descriptor file. Throws a `SyntaxError` when it is broken or lacks an import. Make one per script and share it between channels and services. |
| `types.encode(type, message)` | The bytes of a message, as a `Uint8Array`. `type` is the full name, like `"demo.HelloRequest"`. |
| `types.decode(type, bytes)` | The message in the bytes. Throws a `SyntaxError` when they are broken. Use both for the `value` of a `google.protobuf.Any` and for `grpc-status-details-bin`. |
| `types.method(path)` | `{request, response, clientStream, serverStream}`, or `null`. |
| `types.frame(type, message)` | `encode()` behind the 5-byte prefix of a gRPC message. |

| Protobuf | Read as | Written from |
|---|---|---|
| field name | `sampleRateHertz` | that, or `sample_rate_hertz`; an unknown name throws |
| 32-bit integers, `float`, `double` | number | number; an integer must be whole and in range |
| 64-bit integers | BigInt | BigInt, or a safe integer |
| `bool`, `string` | boolean, string | the same type only |
| `bytes` | `Uint8Array` | `ArrayBuffer`, typed array or `DataView` |
| enum | number | number, or the name of the value |
| message | object | object |
| `repeated` | array | array, or a typed array |
| `map` | object | object |

`null` and `undefined` leave a field out. A message that was read has every field with its default, but for those that know whether they were set (messages, `optional` and `oneof` fields): they are missing when they were not. A wrong value throws a `TypeError` that names the field. The well-known types are plain messages: a `Timestamp` is `{seconds: 1700000000n, nanos: 0}`.

### Metadata, status and errors

Metadata is an object: names in lower case, values as text in printable ASCII, or as bytes when the name ends with `-bin`. An array sends several values; received text values are joined with `", "`. Names of the protocol (`grpc-...`, `te`, `content-type`) throw a `TypeError`.

`status` has the codes: `OK` 0, `CANCELLED` 1, `UNKNOWN` 2, `INVALID_ARGUMENT` 3, `DEADLINE_EXCEEDED` 4, `NOT_FOUND` 5, `ALREADY_EXISTS` 6, `PERMISSION_DENIED` 7, `RESOURCE_EXHAUSTED` 8, `FAILED_PRECONDITION` 9, `ABORTED` 10, `OUT_OF_RANGE` 11, `UNIMPLEMENTED` 12, `INTERNAL` 13, `UNAVAILABLE` 14, `DATA_LOSS` 15, `UNAUTHENTICATED` 16. A `GrpcError` has the `code`, the `message` of the peer and the `metadata` at the end of the call. Failures of the connection and of HTTP/2 become the status gRPC defines for them. Wrong arguments throw a `TypeError` before anything is sent.

Compressed messages are not supported: they fail with `UNIMPLEMENTED`. A `timeout` of the HTTP/2 connection also ends calls that are only waiting for the peer; leave it out for long streams.

### Google services

```
const conn = await new client().connectAsync("speech.googleapis.com", 443);
const speech = new channel(conn, {
    schema: new schema(new file("speech.pb").read()),
    credentials: serviceAccount(key, "https://speech.googleapis.com/"),
});
```

`serviceAccount(key, audience)` makes the `credentials` of a service account: `key` is its JSON key file, as text or parsed, `audience` the service, `"https://"` its host and `"/"`. It signs a token itself ([AIP-4111](https://google.aip.dev/auth/4111)), without a request to Google, and renews it before its hour is over. The schemas are in [googleapis](https://github.com/googleapis/googleapis); [grpc_speech.voda](net/grpc_speech.voda) has the commands.



# API: test

import … from `"voda:test"`

The built-in test runner, in the style of `bun:test` and Jest: register tests with `test()` and `describe()`, check values with `expect()`. The module is written in JS and compiled at its first import.

## Running tests

| Command | Behavior |
|---|---|
| `voda test <file>` | imports the file, which registers its tests, then runs them and prints a report. Exit code 0 when no test failed, 1 otherwise; an error while importing the file is a failure too |
| `voda test <folder>`, `voda test <name>.test.vapp` | runs every `*.test.voda` of an app |
| `voda <name>.test.voda` | the same: a file named `*.test.voda` always runs as tests |
| `-t, --filter <text>` | runs only tests whose full name (`suite > test`) contains the text, or matches it when it is written `/regex/flags` |
| `--timeout <ms>` | the timeout of each test and hook, default 10000 ms |

Tests run one after the other, in the order they were registered. A timeout ends only a test that waits on a Promise; a synchronous loop, or a synchronous `sleep()`, cannot be interrupted. One process runs one file: `run.sh` runs the files of a suite. The file is imported, so its `import.meta.main` is `false`.

## Registering tests

| API | Behavior |
|---|---|
| `test(name, fn, [options])`, `it(...)` | a test. `fn` may be async. `options` is `{timeout}` in ms, or the timeout as a number. A test fails when `fn` throws or its Promise rejects |
| `test.skip(...)` | registered and reported as skipped, not run |
| `test.skipIf(condition)(...)`, `describe.skipIf(condition)(...)` | `test.skip` when `condition` is truthy, `test` otherwise: for a test that needs something the machine or the build may not have, `test.skipIf(!gpu)("decode on the GPU", ...)` |
| `test.only(...)` | when any test or suite is marked `only`, only those run |
| `test.todo(name)` | a placeholder, reported as todo; `fn` is optional |
| `test.failing(...)` | passes when `fn` fails, and fails when it passes |
| `test.each(table)(name, fn, [options])` | one test per row. An array row is spread as the arguments of `fn`, any other row is its one argument. The name may use `%s %d %i %f %j %o %p %# %%`, and `$key` or `$a.b` for an object row. Also `test.only.each` and `test.skip.each` |
| `describe(name, fn)` | a suite: the tests and hooks registered while the synchronous `fn` runs belong to it. Suites nest. An async `fn` throws a `TypeError` |
| `describe.skip`, `describe.only`, `describe.each` | as for `test` |
| `beforeAll(fn)`, `afterAll(fn)` | run once before the first and after the last test of the suite (the file outside any suite), only when the suite has a test to run. A failing `beforeAll` fails every test of the suite; a failing `afterAll` is reported as a failure of its own |
| `beforeEach(fn)`, `afterEach(fn)` | run around every test of the suite and its inner suites: `beforeEach` outer first, `afterEach` inner first and in reverse order. `afterEach` runs also when the test failed |
| `run([options])` | runs the registered tests and resolves `true` when none failed. `options`: `filter` (string or RegExp), `timeout` (ms), `print` (a function that gets each report line; default `console.log`), `file` (a path or URL to import first, which registers its tests) and `args` (the value of `args` while it runs). `voda test` calls it for you |
| `args` | the `--json` value the test file was started with (`voda x.test.voda --json '{"sanitized":true}'`), `{}` without one. Read it in the file: `import {args} from "voda:test"` |

Registering a test or a hook while the tests run throws an `Error`, as does calling `run()` while it runs. A name that is not a string, a missing function, or a timeout that is not a positive number throws a `TypeError` or `RangeError` at once.

## expect

`expect(value, [message])` returns the matchers. A failed matcher throws an `AssertionError` with the value in its message, which starts with `message: ` when one is given. `.not` negates every matcher. `.resolves` and `.rejects` wait for a Promise first: their matchers return a Promise that must be awaited, and `.rejects.toThrow(...)` checks the rejection reason.

| Matcher | Passes when |
|---|---|
| `toBe(v)` | `Object.is(value, v)` |
| `toEqual(v)` | deep equal: arrays, plain objects, `Map`, `Set`, `Date`, `RegExp`, typed arrays, `ArrayBuffer`, errors (name and message); properties that are `undefined` are ignored; cycles are allowed |
| `toStrictEqual(v)` | like `toEqual`, but `undefined` properties count and the prototypes must be the same |
| `toMatchObject(v)` | the value has the properties of `v`, nested objects compared the same way |
| `toBeTruthy()`, `toBeFalsy()`, `toBeNull()`, `toBeUndefined()`, `toBeDefined()`, `toBeNaN()` | as named |
| `toBeGreaterThan(n)`, `toBeGreaterThanOrEqual(n)`, `toBeLessThan(n)`, `toBeLessThanOrEqual(n)` | the comparison holds |
| `toBeCloseTo(n, [digits = 2])` | `\|value - n\| < 10^-digits / 2` |
| `toBeInstanceOf(Class)`, `toBeTypeOf(type)` | `instanceof`, `typeof` |
| `toContain(item)`, `toContainEqual(item)` | a string contains the substring, or an iterable the item (`===`, or deep equal) |
| `toHaveLength(n)` | `value.length === n` |
| `toHaveProperty(path, [v])` | the property exists, `path` is `"a.b"` or `["a", "b"]`; with `v` it also equals `v` deeply |
| `toMatch(textOrRegExp)` | the string contains the text or matches the RegExp |
| `toThrow([expected])` | the function throws; `expected` is a substring of the message, a RegExp, an error class or an error with the same message |
| `toHaveBeenCalled()`, `toHaveBeenCalledTimes(n)`, `toHaveBeenCalledWith(...args)`, `toHaveBeenLastCalledWith(...args)`, `toHaveReturnedWith(v)` | for a `mock()` or `spyOn()` function; anything else throws a `TypeError` |

## mock and spyOn

| API | Behavior |
|---|---|
| `mock([impl])` | a function that records its calls and calls `impl`, if any. Works with `new` |
| `.mock.calls`, `.mock.results`, `.mock.contexts` | the arguments of each call, `{type: "return" \| "throw", value}` of each call, and `this` of each call |
| `.mockImplementation(f)`, `.mockImplementationOnce(f)` | replace the implementation, for every call or for the next call only |
| `.mockReturnValue(v)`, `.mockReturnValueOnce(v)`, `.mockResolvedValue(v)`, `.mockRejectedValue(e)` | shortcuts for implementations |
| `.mockClear()`, `.mockReset()` | forget the calls; `mockReset` also goes back to `impl` |
| `spyOn(object, key)` | replaces the method with a mock that calls the original, also a read-only one such as `console.log`. `.mockRestore()` puts the original property back. A method that is neither writable nor configurable throws a `TypeError` |

## Examples

| Script | Shows |
|---|---|
| [test.voda](test/test.voda) | a test file: suites, hooks, async tests, `each`, `expect`, mocks and spies. Run it with `voda test test.voda` |


# API: app

import {app} from `"voda:app"`

An app is a folder with `main.json` and `main.voda`. `voda pack` makes one signed file of it, `<name>.vapp`, and voda runs it when you accept its signer and nobody changed it.

## Commands

| Command | Behavior |
|---|---|
| `voda init [folder]` | makes a new app: `main.json`, `main.voda`, `lib/`, `img/` and `tests/` with a first test. The name of the folder becomes the name of the app. Without a folder it uses the current one. It never changes a file that is there |
| `voda <folder>` | runs the app while you write it, with the same limits as later. voda packs the folder into its cache first, with a key that only this machine accepts |
| `voda <name>.vapp` | runs a packed app. `--json` gives the argument of its default function, as for a script |
| `voda https://example.com/shop.vapp` | downloads the app, checks it, asks you and runs it, see from an address |
| `voda <name>` | runs an app again that ran from an address before, without asking the site for a new version |
| `--allow-signers <signers>` | runs only apps of these signers, separated by commas; without it those you accept, see keys and signers |
| `--confine <folder>`, `--shared <folder>` | the data folder, instead of the app's own one, and a folder it can only read |
| `voda test <folder>` | runs the tests of the app |
| `voda pack [folder]` | writes `<name>.vapp` to the current folder and prints what is in it. The first time it also makes your key, see below |
| `voda pack --tests [folder]` | writes `<name>.test.vapp`, the app with its tests |
| `--key <file>` | signs with the keys of this file, for a build server or a separate review key |

## From an address

```
voda https://example.com/shop.vapp

shop 1.2.0 wants to run on this machine
  address:     https://example.com/shop.vapp
  signer:      a1ecaff5f855ff4b0c21d8c0b54a514b53bf6a3e1412b5e5f10dee352394be32
  permissions: network
The signature says who made it, not that somebody checked what it does.
Run it? [y/N]
```

- Any web server can hold the file. The address must begin with `https:`; `http:` works only for `localhost`. voda follows up to 5 redirects.
- **One question.** Your answer is for this app of this signer. voda asks again when the app wants more permissions than before, when another signer has signed it, and when the stored file is damaged or gone.
- **The app stays on this machine,** in `~/.local/share/voda/installed`, and is checked at every start. At each start voda asks the server for a new version; with an `ETag` from the server the same file is not sent twice.
- **A new version** starts at once and finds the files of the old one. When the site is down or needs more than a minute, or when what it sends is damaged, older, signed by somebody else or not accepted, voda prints a warning and starts the stored version.
- **On a server** nobody can answer: `voda --allow-signers a1ec...be32 --yes https://...`. `--yes` works only for a signer that you accept, and then also for new permissions.
- The app itself may open other apps of its signer, and of the signers that you accept.

## Older versions

An app does not start when a newer version of it has used its data folder: the old one may not understand the files, and somebody could bring back an error that was fixed. This holds for every way to start it, but not for `voda shop/`, and not when you choose the folder with `--confine` or `options.data`. The error names the file to delete when you want to go back.

## What an app can reach

An app always has folder limits, and its parts have the same limits.

| What | Rule |
|---|---|
| code | only its own scripts. `import "./lib/cart.voda"` starts at the importing script; `"lib/cart.voda"`, `new task("lib/worker.voda")` and `new coro()` start at the folder of the app. `eval()` and `new Function()` throw: only signed text runs. `import.meta.url` is `vapp://shop/lib/cart.voda` |
| its own files | `script.app.get("img/logo.png")`; `script.app` is the object of `app.openAsync()`, `undefined` in a script that is no app |
| other files | one data folder, where relative names of `voda:fs` start: `~/.local/share/voda/apps/<signer>/<name>`, or below `$XDG_DATA_HOME`; on Windows in `%LOCALAPPDATA%\voda`. A new version of the app finds it again |
| network | `"network": true` lets it connect and listen everywhere. Without it `voda:net:*` does not load |
| plugins | only those in `"plugins"`. They are native code without a signature, from `lib/` and `bin/` of voda |
| never | environment variables, child processes, your keys |

## In a coro

```
const shop = await app.openAsync("shop.vapp");
using page = new coro(shop);
const html = await page.runAsync({user: "ada"});
```

A coro loads the app once and calls it often, on the thread of the calling script. The app has the same limits as in a task, and it cannot run text with the `Function` of an object it gets. But the two share objects: the app can call every function you give it, which then has the rights of your script, and change your objects and their prototypes. Use a `coro` for apps you trust, and a `task` for all others. Once a script has started an app in a coro, `Function` and `eval` cannot be callbacks in it, as in `promise.then(Function)`.

## Tests

`voda test shop/` runs every `*.test.voda` of the folder with voda:test, each one as a task with the limits of the app and an empty data folder, which is deleted afterwards. `-t`, `--timeout` and `--json` work as for one file. The exit code is 1 when a test fails, or when the app has none. `voda pack --tests shop` puts the app and its tests into one signed file, and `voda test shop.test.vapp` runs it on another machine. It is signed as a test, so it never runs as the app.

## What is packed

Every file of the folder and its subfolders, except:

- hidden files and folders, such as `.env` and `.git`
- `node_modules`, and `package.json` and `package-lock.json` next to `main.json`
- tests: `*.test.voda`, and the folder `tests` next to `main.json`
- `*.vapp`

Packing stops at a file with a private key in PEM form, at a link, and at a name that some system cannot write. An app has at most 64 MiB. Everybody who has the file can read what is in it: signed is not secret.

## main.json

| Field | Meaning |
|---|---|
| `name` | required: small letters, digits and `-`, up to 64 |
| `version` | required: three numbers, `"1.0.0"` |
| `main` | the script that starts the app, default `"main.voda"` |
| `permissions` | `{"network": true, "plugins": ["sqlite"]}`: what the app needs. Another permission is an error |
| `engines` | `{"voda": ">=3.0.4"}`: the oldest voda that runs it |
| `title`, `description`, `icons` | for people. voda does not read them, nor any other field |

## Keys and signers

A signature is made with two keys, ML-DSA-87, which also resists quantum computers, and Ed25519. Both must be right. The **signer** is named by a fingerprint of 64 hex digits, which `voda pack` prints.

| File | Content |
|---|---|
| `key.pem` | your private keys. Only you can read the file. Keep a copy in a safe place: without it you cannot sign a new version of your apps |
| `local.pem` | the keys for apps that run from a folder on this machine. Do not sign apps for others with it |
| `signers` | whose apps you accept: one fingerprint in a line, `#` starts a comment line. Your own keys are added when they are made. To accept an app of somebody else, add its signer here |

They are in `~/.config/voda`, or in `voda` below `$XDG_CONFIG_HOME`; on Windows in `%APPDATA%\voda`. A signature says who made the app, not that somebody checked what it does.

## API

| API | Behavior |
|---|---|
| `app.init([folder])` | what `voda init` does. Returns `{name, files}` |
| `app.packAsync([folder, options])` | what `voda pack` does. `options`: `key`, `tests: true` and `out`, the file to write. Resolves `{name, version, permissions, file, size, signer, files, leftOut, key, newKey}` |
| `app.openAsync(file, [{signers}])` | reads and checks a `.vapp` file and resolves the app. `signers` is an array of the accepted fingerprints; without it those of `script.options.allow_signers`, or in your file `signers`. It rejects when the signer is not accepted, or the file was changed |
| `new task(shop, [{options}])` | starts the app in a `task`, `thread` or `coro`; `runAsync(args)` calls its default function with `args`, and messages go through `parent`, as for every script. It needs no more than the script that starts it may do, else the call throws. Its data folder is its own, or `options.data`. |
| `new task("lib/worker.voda", {options: {app: shop}})` | starts another script of the app |
| `options.allow_signers` | an array: whose apps the task may open. It inherits the list of its parent, and only the main script can make it shorter |
| `.info` | `main.json` as an object |
| `.files`, `.signer` | the names of the files, the fingerprint of the signer |
| `.get(name)` | a file as an `ArrayBuffer`, `undefined` when the app has none of this name. The name starts at the folder of the app: `"img/logo.png"` |

A script with folder limits can pack only with a `key` in its own folders; it cannot use yours.

## File format

A `.vapp` file is a normal zip without compression, so `unzip -l` shows its content. The zip comment is 7331 bytes: the label `voda app 1` filled up with NULs to 16 bytes, the public keys (ML-DSA-87: 2592, Ed25519: 32) and the signatures (4627 and 64). ML-DSA-87 signs the SHA-512 of everything before the signatures, with the label as context string; Ed25519 signs the label, a NUL and that SHA-512. The fingerprint is the SHA-256 of both public keys. voda refuses a zip that another tool wrote or changed.

## Examples

| Script | Shows |
|---|---|
| [app.voda](app/app.voda) | makes an app, packs it, opens the file and runs it in a task |


# API: web

always-loaded globals

The Web Platform APIs of ECMA-429 (WinterTC): events, abort signals, streams, `fetch()` with its classes, `Blob` and `File`, compression, message channels, the error events of the global scope, `performance` and `navigator`.

They work as in browsers and need no import. A script pays only for what it uses: the first use of one creates its group. Each script, task and coro has its own classes.

## Events

| API | Behavior |
|---|---|
| `new EventTarget()` | Something that events are sent to. A class can extend it. |
| `addEventListener(type, listener[, options])` | Calls `listener`, a function or an object with `handleEvent`, for each event of the type. Options: `once`, `passive`, `capture` and `signal`, an `AbortSignal` that removes it. The same listener is added only once. |
| `removeEventListener(type, listener[, options])` | Removes it. `capture` must be the same. |
| `dispatchEvent(event)` | Calls the listeners now. Returns `false` if one called `preventDefault()` on a cancelable event. An event that is being dispatched throws an `InvalidStateError`. |
| `new Event(type[, {bubbles, cancelable, composed}])` | `type`, `target`, `currentTarget`, `timeStamp`, `defaultPrevented`, `isTrusted`, `preventDefault()`, `stopImmediatePropagation()` and the rest of the DOM Standard. There is no tree: an event has one target. |
| `new CustomEvent(type[, {detail}])` | An event with a value in `detail`. |
| `ErrorEvent` | `message`, `filename`, `lineno`, `colno` and `error`. |
| `MessageEvent` | `data`, `ports`, `source`, `origin` and `lastEventId`. |
| `PromiseRejectionEvent` | `promise` and `reason`. |

An error in a listener does not stop the others. It is an uncaught error, see below.

## AbortController and AbortSignal

| API | Behavior |
|---|---|
| `new AbortController()` | `signal` is its signal; `abort([reason])` aborts it. The reason is a `DOMException` named `AbortError` if none is given. |
| `aborted`, `reason`, `throwIfAborted()` | The state of a signal; the last one throws the reason. |
| `onabort`, the event `abort` | Sent once, when the signal aborts. |
| `AbortSignal.abort([reason])` | A signal that is aborted already. |
| `AbortSignal.timeout(ms)` | Aborts after a time with a `TimeoutError`. It does not keep the script running. |
| `AbortSignal.any(signals)` | Aborts with the first of the signals, and with its reason. |

A signal of another coro works in `AbortSignal.any()` and in the option `signal`, but `instanceof AbortSignal` is false for it.

## Streams

A stream hands over data in chunks, and holds the source back while nobody takes them. A chunk is any value.

| ReadableStream | Behavior |
|---|---|
| `new ReadableStream({start, pull, cancel}[, strategy])` | Calls `pull(controller)` when it wants a chunk; a promise it returns is awaited. The controller has `enqueue(chunk)`, `close()`, `error(reason)` and `desiredSize`. `cancel(reason)` tells the source that nobody needs the rest. |
| `ReadableStream.from(iterable)` | The values of an array, a generator or another iterable object, also an async one. |
| `for await (const chunk of stream)` | Reads all chunks. Leaving the loop cancels the stream; `stream.values({preventCancel: true})` keeps it. |
| `getReader()` | Locks the stream. `read()` resolves `{value, done}`; `releaseLock()`, `cancel(reason)` and the promise `closed`. |
| `pipeTo(writable[, options])` | Writes all chunks and closes the destination; resolves at the end. An error on one side ends the other one. Options: `signal`, `preventClose`, `preventAbort`, `preventCancel`. |
| `pipeThrough({writable, readable}[, options])` | Pipes into `writable` and returns `readable`. |
| `tee()` | Two streams with the same chunks. The faster one decides: chunks wait in memory for the other. |
| `cancel([reason])`, `locked` | Ends a stream without a reader; true while it has one. |

| Streams of bytes | Behavior |
|---|---|
| `new ReadableStream({type: "bytes", ...})` | Its chunks are `Uint8Array`. `enqueue(view)` moves the buffer of the view: it is detached afterwards. The high water mark is in bytes, default 0. |
| `getReader({mode: "byob"})` | `read(view[, {min}])` fills a buffer of the caller and resolves with a view on it, after at least `min` elements. The old view is detached: go on with the buffer of `value`. |
| `controller.byobRequest` | The buffer that waits for data, or `null`: write into `view`, then call `respond(bytes)`, or `respondWithNewView(view)` with another view on the same buffer. After `close()` answer a waiting one with `respond(0)`. |
| `autoAllocateChunkSize` | Gives the source such a buffer also for a normal reader. |

| WritableStream | Behavior |
|---|---|
| `new WritableStream({start, write, close, abort}[, strategy])` | Calls `write(chunk, controller)` for one chunk after the other and awaits what it returns. `controller.error(reason)` fails the stream, `controller.signal` aborts with it. |
| `getWriter()` | `write(chunk)` resolves when the chunk is written. Await `ready` before the next one to respect the limit; `desiredSize` is the room that is left. `close()`, `abort(reason)`, `closed`, `releaseLock()`. |
| `close()`, `abort([reason])`, `locked` | End a stream without a writer. |

| Transforms and strategies | Behavior |
|---|---|
| `new TransformStream({start, transform, flush, cancel}[, writableStrategy[, readableStrategy]])` | `transform(chunk, controller)` may enqueue any number of chunks, `flush(controller)` the last ones. Without `transform` chunks pass unchanged. The controller also has `error(reason)` and `terminate()`. |
| `new TextEncoderStream()` | Text to UTF-8. A character whose halves are in two chunks stays whole. |
| `new TextDecoderStream([label[, {fatal, ignoreBOM}]])` | Bytes to text, with the encodings and options of `TextDecoder`. A character may be split anywhere. |
| `{highWaterMark, size}` | A strategy: how much may wait, and the function that measures a chunk. The default is 1 chunk, and 0 on the readable side of a transform. |
| `CountQueuingStrategy`, `ByteLengthQueuingStrategy` | Strategies that count chunks or bytes: `new CountQueuingStrategy({highWaterMark: 16})`. |

The classes of the readers, writers and controllers, such as `ReadableStreamBYOBReader` or `TransformStreamDefaultController`, are globals too.

A stream of another coro works in `pipeTo()`, `pipeThrough()` and with `new ReadableStreamDefaultReader(stream)`.

## Blob and File

A `Blob` is bytes that never change, with a MIME type. Copies cost nothing: `slice()`, `structuredClone()`, messages and the arguments of tasks share the bytes.

| API | Behavior |
|---|---|
| `new Blob([parts[, {type, endings}]])` | `parts` is an array or another iterable object of buffers, Blobs and texts; everything else is converted to a text. Texts become UTF-8. `type` is kept in lower case. `endings: "native"` gives the texts the line ends of the platform. |
| `size`, `type` | The number of bytes and the MIME type, `""` when there is none. |
| `slice([start[, end[, type]]])` | A Blob with the bytes in between. Negative places count from the end. |
| `text()` | Promise of the text. The bytes are read as UTF-8, whatever the type says. |
| `arrayBuffer()`, `bytes()` | Promise of a copy of the bytes, as an `ArrayBuffer` or a `Uint8Array`. |
| `stream()` | A stream of bytes, in chunks of at most 64 KiB. |
| `textStream()` | A stream of the text, in pieces that never cut a character. |
| `new File(parts, name[, {type, endings, lastModified}])` | A Blob with a `name` and `lastModified` in milliseconds since 1970, now if it is missing. It is not a file on disk: see `voda:fs`. |

A Blob cannot be transferred: there is no need to. A Blob of another coro works everywhere, but `instanceof Blob` is false for it. A plugin reads and makes them through `iblob` and `ifile` of `<voda/objects.hpp>`.

## CompressionStream and DecompressionStream

| API | Behavior |
|---|---|
| `new CompressionStream(format)` | A transform with `readable` and `writable`, for `pipeThrough()`. The formats are `"gzip"`, `"deflate"` (the zlib format) and `"deflate-raw"`. Another one throws a `TypeError`, also `"brotli"`. |
| `new DecompressionStream(format)` | The way back. Data that is damaged or not complete, and data after its end, fail the stream with a `TypeError`. The output before the error can be read. |

Both take buffers and typed arrays and return `Uint8Array` chunks of at most 64 KiB. Limit the output yourself when the data comes from somebody else: 1 MB can become 1 GB.

## fetch

`fetch()` sends an HTTP request. Its promise resolves when the head of the response has arrived; the body is read afterwards. An app needs `"permissions": {"network": true}` in its `main.json`.

| API | Behavior |
|---|---|
| `fetch(input[, init])` | Promise of a `Response`. `input` is an absolute `http:` or `https:` URL, a `data:` URL, a `URL` object or a `Request`. `init` has the options of `Request`. A status like 404 or 500 is no error. A request that fails rejects with a `TypeError` whose message says why, an abort with the reason of the signal. |
| `new Request(input[, init])` | A request that can be sent later, or a changed copy of another one, which takes over its body. The options are below. |
| `method`, `url`, `headers`, `redirect`, `integrity`, `signal`, `keepalive` | What the request was made with. `cache`, `credentials`, `mode`, `referrer`, `referrerPolicy` and `priority` are checked and kept, but have no effect. |
| `new Response([body[, {status, statusText, headers}]])` | A response of the script itself. The status is from 200 to 599. |
| `Response.json(data[, init])`, `Response.redirect(url[, status])`, `Response.error()` | A response with JSON, a redirect (302 by default), and one that stands for an error. |
| `status`, `ok`, `statusText`, `headers`, `url`, `redirected`, `type` | `ok` is true from 200 to 299. `url` is the last one after redirects, without its hash. The headers of a response of `fetch()` cannot be changed. |
| `clone()` | A copy of a request or a response whose body was not read. Both bodies can be read then; what only one of them has read is kept in memory. |

### Options

| Option | Behavior |
|---|---|
| `method` | `"GET"` by default. `CONNECT`, `TRACE` and `TRACK` are refused. |
| `headers` | An object, a list of pairs or a `Headers`. Every name is allowed, also `host`, `cookie` and `origin`. `accept`, `accept-encoding` and `user-agent` are added when they are missing; `content-length` and `transfer-encoding` always come from the body. |
| `body` | A text, a buffer, a `Blob`, a `FormData`, a `URLSearchParams` or a `ReadableStream` of `Uint8Array`s. Not for `GET` and `HEAD`. All but buffers and streams set `content-type`, unless the headers have it. |
| `duplex` | `"half"`, required for a stream as the body. The response can arrive while the body is still sent. |
| `signal` | An `AbortSignal` that ends the request. After the response has arrived it makes the reads of the body fail. |
| `redirect` | `"follow"` (at most 20), `"error"`, or `"manual"`, which gives the 3xx response of the server. 301 and 302 make a `POST` a `GET`, and 303 every method but `HEAD`. A stream as the body cannot be sent again: only 303 can be followed then. Another origin does not get `authorization`, `cookie` and `host`. |
| `protocol` | Of voda: `"h3"` uses HTTP/3 from the first request and nothing else, for servers that are known to speak it. The URL has to be `https:`. Without it the protocol is chosen as in Connections. |
| `integrity` | Hashes like `"sha256-…"` (also `sha384` and `sha512`). The response arrives when its whole body was checked, or the promise rejects. |

### Bodies

`Request` and `Response` share these members. A body can be read once; reading it again, or while its stream has a reader, rejects with a `TypeError`.

| API | Behavior |
|---|---|
| `text()`, `json()`, `bytes()`, `arrayBuffer()`, `blob()` | Promise of the whole body. A text is read as UTF-8, whatever the headers say. There is no limit of the size: use `body` or a signal when the server is not yours. |
| `formData()` | Promise of a `FormData`, for the types `multipart/form-data` and `application/x-www-form-urlencoded`. |
| `body` | The stream of bytes, `null` when there is none. Each chunk is what has arrived, at most 64 KiB unless it was compressed. The server is slowed down while nobody reads. |
| `textStream()` | A stream of the text, in pieces that never cut a character. |
| `bodyUsed` | True once the body was read or cancelled. |

`gzip` and `deflate` in `content-encoding` are decoded. A body that ends too early or is damaged rejects: half a response never looks complete.

### Headers and FormData

| API | Behavior |
|---|---|
| `new Headers([init])` | The names are kept in lower case. An invalid name or value throws a `TypeError`. A value has only characters up to U+00FF, and control characters are refused when the request is sent. |
| `append(name, value)`, `set(name, value)`, `get(name)`, `has(name)`, `delete(name)` | `get()` joins several values with `", "` and returns `null` when there is none. |
| `getSetCookie()` | The values of `set-cookie`, one by one. |
| `entries()`, `keys()`, `values()`, `forEach(fn)` | Sorted by name. `for (const [name, value] of headers)` works too. |
| `new FormData()` | The fields of a form, in their order. `append(name, value[, filename])`, `set()`, `get()`, `getAll()`, `has()`, `delete()` and the iterators as above. A value is a text or a `File`; a `Blob` becomes a `File`. |

### Connections

Each script, task and coro keeps its open connections for the next request: up to 16 idle ones per server and 128 in all, for 30 to 60 seconds. They do not keep the script running and close with it. With `https:` the server chooses between HTTP/2, where all requests share one connection, and HTTP/1.1. `http:` always uses HTTP/1.1. When a server has closed an idle connection, a request that can be repeated is sent again on a new one.

HTTP/3 is used when the server offers it with the header `alt-svc`, like `h3=":443"; ma=3600`. The next request starts to make the QUIC connection in the background and goes over TCP itself; later ones use HTTP/3 as soon as it works. So a network that blocks UDP costs no time: the offer then rests for 5 minutes. The certificate has to be valid for the host of the URL, also when the offer names another host. Offers are kept in memory only.

Connecting may take 30 seconds for each step, and a server may be silent for 300 seconds before its response. Use `AbortSignal.timeout(ms)` for a shorter limit. The certificates are those of the system; on Linux the variable `SSL_CERT_FILE` names others. For own certificates, client certificates or a server see `voda:net`.

Read or cancel every body. A connection whose response is neither read nor cancelled stays open until the garbage collector finds the response.

## MessageChannel and MessagePort

| API | Behavior |
|---|---|
| `new MessageChannel()` | Two connected ports, `port1` and `port2`. |
| `postMessage(message[, transfer])` | Sends a structured clone to the other port, in order. `transfer` is a list of objects to move, or `{transfer}`. A value that cannot be cloned throws a `DataCloneError`. |
| `onmessage`, the event `message` | Gets a `MessageEvent`. Setting `onmessage` starts the port. |
| `start()` | Starts the port; needed with `addEventListener()`. Until then messages wait. |
| `close()` | Closes both ends. Messages that were sent before still arrive. There is no event for it. |

An open port does not keep the script running, a message on its way does. A port cannot be transferred: use the messages of a `task` to talk to another script.

## The global scope

`globalThis` is an `EventTarget`, and `self` is another name for it.

| API | Behavior |
|---|---|
| `onerror`, the event `error` | An error that nobody caught: in a timer, a microtask, a listener or a message handler, or from `reportError()`. It ends the script, unless a listener calls `preventDefault()` or `onerror` returns `true`. `onerror` gets `(message, filename, lineno, colno, error)`. |
| `onunhandledrejection`, the event `unhandledrejection` | A promise was rejected and has no handler. voda logs it, unless the event is canceled. |
| `onrejectionhandled`, the event `rejectionhandled` | Such a promise got a handler later. |
| `reportError(error)` | Reports an error as if nobody had caught it. |

The error that ends the script itself, thrown at its top level or by its default function, is the result of the script and raises no event. A coro has its own events: they are not sent to the script that started it. An error thrown by a listener of `error` ends the script.

## performance and navigator

| API | Behavior |
|---|---|
| `performance.now()` | Milliseconds with fractions since the script or coro started, from a clock that never goes back. |
| `performance.timeOrigin` | When that was, in milliseconds since 1970. `toJSON()` has it too. |
| `navigator.userAgent` | `"voda"`, the name that the HTTP clients send. |

## Errors

| Case | Behavior |
|---|---|
| a wrong argument or receiver, a missing argument | throws a `TypeError` |
| a negative `highWaterMark`, a size that is no finite number | throws a `RangeError` |
| a stream that has a reader or a writer already | `getReader()`, `getWriter()` and `tee()` throw a `TypeError`, `pipeTo()` rejects with it |
| a source, sink or transformer that throws or rejects | fails its stream with that error: pending and later calls reject with it |
| `new` for `AbortSignal`, `MessagePort`, `Performance`, `Navigator` or a controller of a stream | throws a `TypeError` |
| `structuredClone()` or a message with an object of these classes | throws a `DataCloneError`; streams and ports cannot be transferred either. `Blob` and `File` are cloned |
| `fetch()` of an app without the network permission | rejects with a `TypeError` |

## Differences from the standard

voda follows the [Minimum Common Web API](https://min-common-api.proposal.wintertc.org/) (ECMA-429) and checks it with the Web Platform Tests and test262. These are all known differences.

| Subject | voda |
|---|---|
| no origin | no CORS, no `Origin` header, and the modes `cors` and `no-cors` do the same |
| headers | no header is forbidden: a script may set and read all of them, also `host`, `cookie` and `set-cookie`. Control characters in a value are refused when the request is sent |
| no store of cookies and no HTTP cache | `credentials` and `cache` have no effect; send `cookie` yourself |
| `redirect: "manual"` | gives the real response with its status and headers, not an empty one with status 0 |
| a stream as the body over HTTP/1.1 | is sent in chunks; the standard asks for HTTP/2 |
| the option `protocol` of `fetch()` | is an extension of voda |
| URLs | a script has no base URL, so `fetch()` needs a complete one. `file:`, `blob:` and `about:` do not load, and there is no `URL.createObjectURL()` |
| content encodings | `gzip` and `deflate`; no `br` and no `zstd`. The compression streams have `gzip`, `deflate` and `deflate-raw` |
| `TextDecoder` | knows UTF-8, UTF-16 and windows-1252, and none of the other legacy encodings, such as ISO-8859-2, KOI8-R or Shift_JIS |
| transfer and clone | `MessagePort` and streams cannot be transferred, a `CryptoKey` cannot be cloned |
| `structuredClone()` | drops the `cause` of an `Error`. A resizable `ArrayBuffer` gets a fixed size |
| timers | return a `Timeout` that converts to a number, take only functions and no text, and wait at least 1 ms |
| an uncaught error | ends the script, unless a handler of `error` or `unhandledrejection` calls `preventDefault()` |
| `console` | its methods never throw, also when the conversion of a label does. `fatal()`, `panic()` and `critical()` are extensions of voda |
| `QuotaExceededError` | is a `DOMException` with this name, without `quota` and `requested` |
| `navigator` | has only `userAgent` |
| Web Crypto | limits the operations that run at the same time and the size of their input, see voda:crypto. There is no Ed448 and no X448 |
| does not exist | `performance.mark()` and `measure()`, `FileReader`, `FileList`, `BroadcastChannel`, `Worker`, `WebSocket`, `XMLHttpRequest`, `WebAssembly`, `Atomics`, `Intl` |

## Examples

| Script | Shows |
|---|---|
| [events.voda](web/events.voda) | an own EventTarget, CustomEvent, listeners with `once` and `signal` |
| [abort.voda](web/abort.voda) | cancel work with a signal, a timeout and `any()` |
| [streams.voda](web/streams.voda) | a source that is read as needed, a pipe with a transform, a signal that ends it |
| [byte_streams.voda](web/byte_streams.voda) | bytes read into a buffer of the caller, text that arrives in pieces |
| [blob.voda](web/blob.voda) | a Blob from parts, slices, a File in a message, a large one in pieces |
| [compression.voda](web/compression.voda) | gzip a text and read it back, with a limit |
| [fetch.voda](web/fetch.voda) | JSON, a form with a file, a response in parts, errors, a time limit |
| [fetch_h3.voda](web/fetch_h3.voda) | HTTP/3 with the option `protocol`, and with an offer of the server; needs a certificate |
| [global_events.voda](web/global_events.voda) | log uncaught errors and rejections and keep running |
| [message_channel.voda](web/message_channel.voda) | two ports, a transferred buffer and a reply |


# API: media

plugin — import … from `"media.plugin"`

Audio capture and playback with [miniaudio](https://miniaud.io/), plus image files, audio and video frames and [libyuv](https://chromium.googlesource.com/libyuv/libyuv/) pixel operations. One library, `lib/media.plugin`, with miniaudio, libyuv, libjpeg-turbo, libspng and libwebp linked into it; libvoda itself has no media code, so scripts that do not import it do not load it.

## Platforms

| Platform | Backends |
|---|---|
| Linux | PulseAudio (also PipeWire's), ALSA, JACK — loaded at run time, nothing to install to build |
| Android | AAudio, OpenSL\|ES |
| macOS, iOS | Core Audio |
| Windows | WASAPI, DirectSound, WinMM |
| all | `"null"` — no hardware, runs on a real time clock; for tests |

## Waiting: coroutine or Promise

Every call that waits for the device comes twice. `read()`, `write()` and `drain()` suspend only the calling script — the other scripts on its thread keep running. `readAsync()`, `writeAsync()` and `drainAsync()` return a Promise. Both forms are the same native call, settled from the audio thread. A stop of the script ends its wait at once: a waiting `read()` takes no sample, and the audio of a waiting `write()` is not played.

## Module functions

| API | Behavior |
|---|---|
| `devices(backend?)` | `{backend, playback: [{index, name, default}], capture: […]}` |
| `backends()` | the backends built for this platform, best first: `["pulseaudio", "alsa", "jack", "null"]` |
| `audio_sample({format, rate, channels, time?}, data)` | an `audio_sample` from an ArrayBuffer or typed array; planar formats hold one plane after the other |
| `miniaudio` | the miniaudio version |

## Device options

| Option | Meaning |
|---|---|
| `backend` | a name from `backends()`; default: the first that works |
| `device` | an index from `devices()` or (part of) its name; default: the system default |
| `format` | `"u8"`, `"s16"`, `"s32"` or `"f32"` (default) |
| `rate` | samples per second, default 48000 |
| `channels` | default 1 for the microphone, 2 for the speaker |
| `period` | ms per device callback, default 10 |
| `queue` | microphone: samples kept while nobody reads, default 100 — then the oldest are dropped |
| `buffer` | speaker: ms queued before `write()` waits, default 100 |

## microphone

| API | Behavior |
|---|---|
| `new microphone(options?)` | opens the capture device |
| `.start()`, `.stop()`, `.close()` | stop and close wake every waiting read |
| `.read()` | the next `audio_sample` (one period), suspending the script; `null` when stopped and nothing is queued |
| `.readAsync()` | the same as a Promise |
| `.clear()` | drop the queued samples |
| `.running`, `.open`, `.name`, `.backend` | state of the device |
| `.format`, `.rate`, `.channels`, `.period` | what the samples hold; `period` in frames |
| `.available`, `.dropped` | samples queued; samples lost to a full queue |

A sample's `time` is its position since capture started, in microseconds. Calling `start()` again while running leaves the timeline unchanged. A restart after `stop()` drops the old queued samples and starts at time zero.

## speaker

| API | Behavior |
|---|---|
| `new speaker(options?)` | opens the playback device |
| `.start()`, `.stop()`, `.close()` | stop and close wake every waiting write and drain |
| `.write(sample)` | waits for playback room, then queues the converted sample and returns the frames queued |
| `.writeAsync(sample)` | resolves when admitted to the playback queue. Up to 128 requests and 8 MiB of converted audio can wait for room; further writes reject |
| `.drain()`, `.drainAsync()` | wait until the queue is played |
| `.clear()` | drop the queued audio |
| `.queued`, `.buffer` | frames queued; frames queued before write() waits |
| `.played`, `.time`, `.underruns` | frames played, the same in microseconds; callbacks that ran out of audio |
| `.running`, `.open`, `.name`, `.backend`, `.format`, `.rate`, `.channels`, `.period` | as for the microphone |

One sample larger than the playback buffer can be admitted when the queue is empty. Before `start()`, and while stopped, writes queue without waiting. While running, `drainAsync()` waits until all admitted and pending writes have played.

## audio / video

`audio` and `video` wrap native frames. A JavaScript object starts invalid, so there is no sample or pixel data to read until a frame is created on the C++ side. Writes to an invalid frame are ignored.

| API | Behavior |
|---|---|
| `new audio()`, `new video()` | an invalid frame |
| `.is_valid` | true when the frame holds data |
| `.time` | presentation time in microseconds |
| `.channels`, `.samples_per_sec`, `.avg_bytes_per_sec`, `.bits_per_sample` | `audio` only: the format, 0 for an invalid frame |
| `.assign(frame)` | take over another frame of the same class |
| `.reset()` | clear the frame |

## libyuv

`libyuv` works on `video_sample` frames in CPU memory: format conversion, scaling, rotation, mirroring and MJPEG. A frame is backed by a `buffer`; the operations return new frames or read-only buffers. Formats: `i420`, `i422`, `i444`, `i010`, `i210`, `i410`, `nv12`, `nv21`, `p010`, `yuy2`, `uyvy`, `argb`, `abgr`, `bgra`, `rgba`, `rgb24`, `raw` and `gray8`. Planes are packed in the order Y, U, V (or one plane for the packed formats); interleaved chroma and packed 4:2:2 rows are padded to a whole pixel pair when the width is odd.

| API | Behavior |
|---|---|
| `libyuv.version` | the libyuv version |
| `libyuv.frame({format, width, height, rotate?, space?, range?, time?}, data)` | a `video_sample` from an ArrayBuffer or typed array; an empty buffer makes a zeroed frame |
| `libyuv.buffer(frame)` | the frame bytes as one packed, read-only `buffer` |
| `libyuv.convert(frame, {format?, width?, height?, rotate?, space?, range?})` | another format and/or size; defaults come from the frame |
| `libyuv.scale(frame, width, height)` | the same format at another size, bilinear |
| `libyuv.rotate(frame, degrees)` | 0, 90, 180 or 270 clockwise; 90 and 270 swap the dimensions |
| `libyuv.mirror(frame, horizontal)` | `true` mirrors left/right, `false` top/bottom |
| `libyuv.encode_jpeg(frame, quality)` | MJPEG bytes as a read-only `buffer`; quality 1–100 |
| `libyuv.decode_jpeg(buffer)` | an `i420` frame from a `buffer`, ArrayBuffer or typed array |
| `libyuv.converter()` | a `video_converter` object (core_js): `convert(frame[, to])` / `convertAsync()` with the conversions of `libyuv.convert()`, without `rotate`; any plugin's `video_sample` in, thread safe |

Geometry changes keep the pixel format, timestamp and duration. A quarter turn of a 4:2:2 format also resamples its chroma to fit the rotated frame. Conversion and scaling carry `rotation` metadata. RGB/YUV conversions honor the YUV color space and range, defaulting to BT.601 limited when unspecified. For YUV-to-YUV results, `space` and `range` overrides set metadata. Dimensions must be integers from 1 to 32767 and the packed frame must fit in a signed 32-bit byte count. Native 10-bit planes must hold aligned 16-bit elements and have an even byte stride. Padded input rows are supported when the plane contains the last row. Output from `libyuv.buffer()` is still tightly packed.

## image

An `image` is an immutable still image. Its pixels are packed, top-down R,G,B,A bytes with straight alpha, called `abgr` in Voda's libyuv pixel formats.

| API | Behavior |
|---|---|
| `new image({width, height, color?, maxPixels?}, pixels?)` | Create transparent black, fill with a number in `0xRRGGBBAA` order, or copy an exact `width × height × 4` byte raster. Use either `color` or `pixels`. |
| `image.open(path, {maxPixels?}?)` | Load a regular file. Recognizes the format from the bytes, including when the extension is missing or different. |
| `image.decode(bytes, {maxPixels?}?)` | Decode a complete file from memory. A native packet also supplies its timestamp and duration. |
| `image.info(pathOrBytes, {maxPixels?}?)` | Read `{format, width, height}` from the source header without allocating pixels. A readable header does not guarantee that the full image decodes. |
| `image.from_sample(frame, {maxPixels?}?)` | Copy a supported `video_sample`, apply its clockwise rotation, and preserve its timestamp and duration. Use the `libyuv` operations to scale or otherwise transform the pixels. |
| `.width`, `.height`, `.format`, `.size`, `.time`, `.duration` | Read-only. `format` is `"abgr"`; `size` is the decoded byte count; time and duration are microseconds, zero for files and raw pixels. |
| `.sample()` | Share the read-only `video_sample`, with a single plane of stride `4 × width`. Reading the plane's bytes in JavaScript returns a copy. |
| `.encode(format, options?)` | Return a read-only `packet` containing a complete image file. It implements `voda.packet` and `voda.buffer`, with `media: "data"` and codec `mjpeg`, `png`, `webp` or `bmp`. `buffer()` returns a copy of the bytes as an ArrayBuffer. |
| `.save(path, options?)` | Write a complete image and return the encoded byte count. An explicit `options.format` overrides the extension. After writing a temporary sibling file and flushing it to disk, replace the destination in one rename. A failure leaves the existing file intact. A replaced file keeps its permissions and, where the saving user may set it, its group; otherwise the group gets no rights. Its owner, extended attributes and hard links are not kept. A new file gets `0644` less the umask on POSIX. |

| Format | Reading and writing | Encoding options |
|---|---|---|
| `jpeg`, `jpg` | 8-bit grayscale, RGB or YCbCr JPEG, including progressive input. Encoding discards alpha. | `quality` 1–100, default 90 |
| `png` | PNG including palette transparency and interlacing. 16-bit input becomes 8-bit. APNG returns the default PNG image, which may be a poster. | `level` 0–9, default 6 |
| `webp` | Still images with alpha. Lossless mode preserves all four bytes per pixel. Encoding supports up to 16383 pixels on either side. | `quality` 1–100, default 80; `lossless` is a Boolean, default false. In lossless mode quality controls encoding effort. |
| `bmp` | Uncompressed 24- and 32-bit Windows BMP with 40-, 108-, or 124-byte image headers, either row order. The fourth input byte is unused. Output is 24-bit and discards alpha. | None |

Paths accept strings and `voda:fs` paths. Byte inputs accept ordinary ArrayBuffers, typed-array views or read-only native buffers. The limits are 32767 pixels per side, 32 million pixels by default (`maxPixels` can be 1 to 64 million), and 128 MiB per encoded file. PNG also limits individual metadata chunks to 16 MiB and cached chunks to 32 MiB. Unsupported variants, malformed input, invalid options and I/O errors throw. Image files do not store Voda timing; EXIF orientation and color profiles are not applied.

These calls are synchronous. Pass a sample or packet directly to a `voda:async` task to do codec work on a pool thread.

## Folder limits

For a script with folder limits `image.open()` and `image.info()` read files in `data` and `shared`, and `save()` writes in `data`. Microphone, speaker and camera are not limited.

## Examples

| Script | Shows |
|---|---|
| [microphone.voda](media/microphone.voda) | recording with `read()`, the level of the samples |
| [speaker.voda](media/speaker.voda) | playing generated tones with `write()`, `writeAsync()` and `drainAsync()` |
| [loopback.voda](media/loopback.voda) | listing devices, the microphone into the speaker with Promises |
| [main.voda](media/main.voda) | frame validity, time in microseconds, reset |
| [libyuv.voda](media/libyuv.voda) | an I420 frame converted, scaled, rotated, mirrored and sent through MJPEG |
| [image.voda](media/image.voda) | create pixels in memory, save and open a file, and pass a sample through a WebP packet |


# API: FFmpeg

plugin — import … from `"FFmpeg.plugin"` — built with `VODA_BUILD_FFMPEG_PLUGIN` (on by default)

FFmpeg 9, loaded at run time. The plugin links no FFmpeg library: it loads the FFmpeg that is installed, and offers only what that build has.

## Loading

FFmpeg is loaded once per process, by `ffmpeg.load()` or by the first use of anything that needs it. Each library must be of the FFmpeg 9 major: libavutil 61, libswresample 7, libswscale 10, libavcodec 63, libavformat 63, libavfilter 12, libavdevice 63.

| Where | Looked for |
|---|---|
| `load({avcodec: file, …})` | the named file only, for that library |
| `load({dir})` | that folder only |
| nothing named | `VODA_FFMPEG_DIR`, then `<plugin folder>/ffmpeg`, then the system library path |

File names: `libavcodec.so.63` or `libavcodec.so` (Linux), `libavcodec.63.dylib` or `libavcodec.dylib` (Apple), `avcodec-63.dll` (Windows). Libraries load in dependency order, avutil first, and find each other among the loaded ones.

libavutil, libswresample, libswscale and libavcodec are required. libavformat, libavfilter and libavdevice are optional: when one is missing, only what needs it fails, with the reason it is missing.

A missing or wrong library throws with every file it tried, for example `libavutil 61 (FFmpeg 9) is not found - give its folder with ffmpeg.load({dir}) or VODA_FFMPEG_DIR. Tried: ./libavutil.so.61: not found`, or `libavutil 58 - this plugin needs libavutil 61 (FFmpeg 9)`.

## ffmpeg

| Member | Type | Behavior |
|---|---|---|
| `load([options])` | function | loads FFmpeg and returns `libraries`. `options`: `{dir}` and/or one file per library (`avutil`, `swresample`, `swscale`, `avcodec`, `avformat`, `avfilter`, `avdevice`). Once loaded, a call with nothing named or the loaded files returns again; other files throw (`FFmpeg is loaded already …`) |
| `loaded` | boolean | whether FFmpeg is loaded; never loads it |
| `libraries` | object | the file of each library, `null` for an optional one not loaded |
| `versions` | object | `ffmpeg` (e.g. `"9.1"`) and each library's `"major.minor.micro"`, `null` when not loaded |
| `configuration` | string | the `configure` options FFmpeg was built with |
| `license` | string | the license of the build, e.g. `"LGPL version 2.1 or later"` |
| `codecs([filter])` | function | the encoders and decoders of the build, see below |
| `formats([filter])` | function | muxers and demuxers (devices included); needs libavformat |
| `protocols()` | function | `[{name, input, output}]`; needs libavformat |
| `filters()` | function | `[{name, description}]`; needs libavfilter |

## Samples

FFmpeg's own uncompressed frames, the counterpart of media.plugin's `libyuv.frame()`. They are plain `video_sample` / `audio_sample` objects: media.plugin, other plugins and other scripts read them, and FFmpeg takes any of theirs. A sample keeps FFmpeg loaded while it exists.

| Function | Behavior |
|---|---|
| `ffmpeg.video_sample(desc[, data])` | `desc`: `{format, width, height, rotate?, space?, range?, time?, duration?}`; `format` one of `i420 i422 i444 i010 i210 i410 nv12 nv21 p010 yuy2 uyvy argb abgr bgra rgba rgb24 raw gray8`, sides 1..16384, `rotate` 0/90/180/270, `space` `bt601`/`bt709`/`bt2020`, `range` `limited`/`full`, times in microseconds. `data`: the planes packed one after another, rows tight (the bytes of `libyuv.buffer()`) — an ArrayBuffer, a typed array or a voda buffer; without it the frame is zeroed. |
| `ffmpeg.audio_sample(desc, frames[, data])` | `desc`: `{format, rate, channels, layout?, time?, duration?}`; `format` one of `u8 s16 s32 f32 f64` (interleaved) or `u8p s16p s32p f32p f64p` (planar), 1..64 channels, `layout` a channel mask whose bit count is `channels` (0: unspecified). `frames`: samples per channel. `data`: interleaved, or planar one channel after another; without it, silence. |

A new sample is writable (`time` and `duration` settable). Sending it to another script needs `{transfer: [sample]}`; the sender lets go.

A wrong description throws and says what is wrong, e.g. `video_sample: unknown key "heigth" - use format, width, height, rotate, space, range, time, duration` or `video_sample: 5 bytes, 6 expected for 2x2 i420`. FFmpeg's own failures carry FFmpeg's message (category `ffmpeg`).

## Converters

Objects of the core_js kinds `video_converter` and `audio_resampler`: their methods are the same for every plugin (media.plugin's `libyuv.converter()` is another `video_converter`). They take any plugin's samples, can be shared with other scripts and tasks, and serialize concurrent calls inside.

| Function | Behavior |
|---|---|
| `ffmpeg.video_converter([{scaler, threads}])` | swscale. `scaler`: `bicubic` (default), `bilinear`, `fast_bilinear`, `point`, `area`, `lanczos`, `spline`; `threads` 0 (all cores, default) .. 64. `c.convert(frame, {format?, width?, height?, space?, range?})` / `convertAsync()` return a new frame; rotation stays metadata. |
| `ffmpeg.audio_resampler({format, rate, channels, layout?, frame_size?})` | swresample to that output. `frame_size`: every output has exactly that many samples (an encoder's frame), the last of a stream may be shorter; 0 (default): as they come. `r.resample(sample)` / `resampleAsync()` return an array of samples, `r.flush()` / `flushAsync()` the rest. Output times count from the first input's; one input format per stream; after `flush()` a new stream starts. |

Errors say what is wrong: `convert(): unknown key "rotate" - use format, width, height, space, range`, `audio_resampler: "rate" is required`. The Async forms reject instead of throwing.

## Codecs

Encoders and decoders over libavcodec. They are the core_js kinds `video_encoder`, `video_decoder`, `audio_encoder`, `audio_decoder`: the options, `config`, `info` and the methods (`encode()` / `encodeAsync()`, `decode()`, `flush()`, `reset()` …) are described on the core_js page and are the same for every plugin's codec. Encoding and decoding return arrays: 0..n outputs per input.

| Function | Behavior |
|---|---|
| `ffmpeg.video_encoder(options)` | e.g. `{codec: "h264", width: 1280, height: 720, bitrate: 2_000_000, realtime: true, options: {preset: "veryfast"}}`. Any input frame is taken: one of another format, size or (MJPEG) range is converted; an FFmpeg frame of the right one is used without a copy and frozen. `fps` defaults to 30 for rate control. `realtime` sets the implementation's low latency options (libx264/libx265 `tune=zerolatency`, libvpx `deadline=realtime`, libaom `usage=realtime`, nvenc `zerolatency`). A forced keyframe is an IDR frame. `set_rates()` works on libx264 (bitrate, not fps). |
| `ffmpeg.video_decoder(options[, extradata])` | `extradata`: the encoder's (SPS/PPS, av1C …) - an ArrayBuffer, a typed array or a buffer. Frames come out as decoded (no copy, read only) or converted to `format`. With more than one thread a frame can come out a few packets later (frame threads); `threads: 1` gives each frame with its packet. |
| `ffmpeg.audio_encoder(options)` | e.g. `{codec: "aac", format: "s16", rate: 48000, channels: 2, bitrate: 128000}` - the input; it is resampled to what the implementation takes and cut into its `frame_size`. One input format per stream: `flush()` before another. `set_bitrate()` and `set_packet_loss()` are not supported by FFmpeg's encoders. |
| `ffmpeg.audio_decoder(options[, extradata])` | Samples as decoded, or resampled to `format` / `rate` / `channels`. Raw formats (`pcm_*`, `g711_*`) need `rate` and `channels`. `conceal()` is not supported. |
| `ffmpeg.codec_factory({video_encoders?, video_decoders?, audio_encoders?, audio_decoders?})` | an `icodec_factory` object (`name`: `"ffmpeg.codec_factory"`) for a consumer that makes its codecs on demand, such as `new peer({}, factory)` of WebRtc.plugin. Each key is an array of the options above for one codec, without the stream's own ones, which the consumer gives (`width`, `height`, `bitrate`, `max_bitrate`, `fps`; audio `format`, `rate`, `channels`, `layout`): `{video_encoders: [{codec: "h264", implementation: "h264_nvenc"}], video_decoders: [{codec: "h264"}]}`. The implementations are checked at once; each codec once per key, at least one entry in all. Errors: an unknown key, a stream key (`"width" comes from the stream`), a codec named twice, what `video_encoder()` … would throw. |
| `ffmpeg.packet({codec, time?, decode_time?, duration?, keyframe?}, data)` | a packet of encoded bytes from elsewhere (a network, a file) to feed a decoder; `decode_time` defaults to `time`. Packets the encoders make go to a decoder (and later a muxer) without a copy. |

**Choosing the implementation**: `implementation` names one (`"libx264"`, `"h264_nvenc"`, `"opus"`) - that one or an error. Without it, the first one of the build that is neither experimental nor hardware and takes a voda format: libx264, libx265, libvpx, libvpx-vp9, libaom-av1, mjpeg; aac, libmp3lame, flac … The native Opus encoder is experimental: `implementation: "opus"`. Hardware ones (nvenc, v4l2m2m) only by name.

Errors say what the build has: `video_encoder: h264_nope is not in this FFmpeg build - h264 encoders: libx264, libx264rgb, h264_nvenc, h264_v4l2m2m`, `video_encoder: libx264 has no option "nope"`, `audio_encoder: aac has no option "fec"` (`fec`, `dtx`, `application` and `frame_duration` need libopus), `video_encoder: libx264 takes i420 i422 …, not abgr`. A config FFmpeg refuses (an odd size for 4:2:0) fails with `does not open with these settings` and FFmpeg's reason in the log.

## Input and output

Demuxers and muxers over libavformat: the classes `input` and `output`. A URL is anything the build's protocols open (`ffmpeg.protocols()`): a file name, `file:`, `http(s):`, `rtmp:`, … The calls that wait run on the pool, one at a time per object and in the order in which you make them, also when you do not await each one. They have both forms: `read()` suspends the script, `readAsync()` returns a Promise. Times are microseconds, as everywhere in voda.

```js
import {ffmpeg, input, output} from "FFmpeg.plugin";

const src = new input("in.mkv");                          //  opens it now
const dst = new output("out.mp4");
for (const s of src.streams) dst.add_stream(src, s.index);  //  remux: no decoding
for (let p; null !== (p = src.read());) dst.write(p.packet, p.stream);
dst.close();                                              //  writes the trailer
```

| input | Behavior |
|---|---|
| `new input(source?, {format?, options?, timeout?})` | `source`: a URL or file name, or the bytes of a whole file (an ArrayBuffer, a typed array or a buffer - read from memory). Given, it is opened here, on the script's thread - for a network source that this script also feeds, use `new input()` and `await openAsync(url)`, which wait on the pool. `format`: a demuxer name (`ffmpeg.formats({demuxer: true})`), else FFmpeg probes. `options`: the demuxer's and protocol's AVOptions - one it does not take fails (`demuxer matroska,webm has no option "x"`). `timeout`: milliseconds for each wait (open, read, seek), 0 - none; a call past it fails with `timed out`. |
| `open(source, options?)` / `openAsync` | opens (another) source, closing the one before; gives `streams`. |
| `read()` / `readAsync` | `{stream, packet}` - the next packet of any stream in file order, `null` at the end. The packet is the core_js `packet` kind (`codec`, `time`, `decode_time`, `duration`, `keyframe`, `size`) - it goes to a decoder or an output without a copy, and to other scripts by reference. |
| `seek(time)` / `seekAsync` | to the keyframe at or before `time` (microseconds, the times of the packets). |
| `close()` / `closeAsync` | closes it; a call that waits (network) stops with `closed while it waited`. Reads after it fail. |
| `decoder(index, options?)` | a `video_decoder` / `audio_decoder` for the stream: its codec, size or rate, channels and extradata, plus `options` (the decoder options, e.g. `{threads: 1, format: "nv12"}`). |
| `streams` | `[{index, media, codec, codec_name, duration, frames, bitrate, metadata, ...}]`; video adds `width`, `height`, `format`, `fps`; audio `rate`, `channels`, `layout`, `format`, `frame_size`. `codec` is the voda codec or `"unknown"` (`codec_name` is FFmpeg's). |
| `format`, `duration`, `metadata`, `is_open` | the demuxer's name, the length in microseconds (0 - unknown), the tags. |

| output | Behavior |
|---|---|
| `new output(url \| null, {format?, options?, timeout?})` | the format from `format` (a muxer name) or the URL's extension. `null`: into memory - `format` is required. `options`: the muxer's and protocol's AVOptions (`{movflags: "+faststart"}`), checked at the first write. MP4/MOV are written with a microsecond movie time scale unless `movie_timescale` is given. |
| `add_stream(encoder)` | a stream for an encoder's packets: an FFmpeg encoder gives all its parameters, another plugin's its codec, size or rate and extradata. Returns the stream index. Files (matroska, flv, …) want the codec headers before the first packet: make the encoder with `options: {flags: "+global_header"}` - without them the first write fails and says so. MP4 and MPEG-TS take either. |
| `add_stream(input, index)` | a copy of an input's stream, for remuxing its packets. |
| `write(packet, stream)` / `writeAsync` | the first one opens the file and writes the header, so add every stream before it. Packets are interleaved by time; one without bytes is skipped. |
| `close()` / `closeAsync` | writes the trailer and closes. Streams and no packets still make a file; no streams - no file. An output released without `close()` writes its trailer then and logs a warning. |
| `take()` | a memory output's bytes written so far, as an ArrayBuffer, taken out. Streaming formats (`mpegts`, fragmented mp4 `{movflags: "+frag_keyframe+empty_moov"}`) can be taken while writing; the others go back to fill in earlier bytes, so take them after `close()`. |
| `format`, `stream_count` | the muxer's name, the streams added. |

Errors: `input.open("x.mp4"): No such file or directory`, `this FFmpeg has no demuxer "x"`, `no muxer "x"`, `new output(): no format for "x.nope" - give {format}`, `output.add_stream: add every stream before the first write()`, `output.write: no stream 2 - there are 1`, `input.read: the input is not open`, `input.seek: seek(time) - the time in microseconds, a number`. A missing libavformat fails every call with its reason.

## Network

`input` and `output` take any URL the build's protocols open (`ffmpeg.protocols()`); the network is started when FFmpeg is loaded. Each side can be the client or the server:

| Protocol | Send (output) | Receive (input) |
|---|---|---|
| TCP | `new output("tcp://host:port", {format: "mpegts"})`, or `"tcp://0.0.0.0:port?listen=1"` to wait for a reader | `new input("tcp://host:port")`, or `?listen=1` to wait for a sender |
| UDP | `"udp://host:port?pkt_size=1316"`, `format: "mpegts"` | `"udp://0.0.0.0:port"`, `format: "mpegts"` - there is no end: stop on a `timeout` |
| HTTP | `"http://0.0.0.0:port/live.ts"`, `options: {listen: 1}` - serves one client; or a POST/PUT to a server | `"http(s)://host/path"`, HLS (`.m3u8`) and DASH (`.mpd`) playlists |
| RTMP | `"rtmp://host/app/key"`, `format: "flv"` - encoders with `flags: "+global_header"` | `"rtmp://host/app/key"` plays; `options: {listen: 1}` takes one publisher. FFmpeg reads the publisher's disconnect as `Input/output error`, not the end |
| RTSP | `"rtsp://host/path"`, `format: "rtsp"`, `options: {rtsp_transport: "tcp"}` - publishes (ANNOUNCE/RECORD) | `"rtsp://host/path"` plays; `options: {listen_timeout: seconds}` takes one publisher (give it: FFmpeg's default -1 fails). On macOS the publisher's disconnect can read as `Connection reset by peer`, not the end |
| SRT, … | when FFmpeg is built with them (libsrt): `"srt://host:port?mode=caller\|listener"` |

**Waiting**: opening, reading and writing wait for the peer on the pool, never on the script's thread. Each call that waits holds a thread of the pool, which has at least one per CPU core (`VODA_POOL_THREADS`) for such calls. More calls are queued: when senders hold every thread, the receivers they wait for do not start. `timeout` (milliseconds) bounds each wait - `input.read: no answer within the timeout of 1000 ms`. `close()` stops a call that waits - an open for a sender, a read, the first write of a listening output - with `closed while it waited`; releasing the object does too. A refused connection fails at once (`Connection refused`).

A live receiver probes the stream before `open()` returns: with little data (a slow or short stream) give `options: {analyzeduration: 100000}` (microseconds) or a smaller `probesize`, or `open()` waits for more.

## Folder limits

For a script with folder limits `input` reads files in `data` and `shared`, and `output` writes in `data`. Network URLs work as usual. FFmpeg opens files by itself too, so these are refused:

- protocols that reach or wrap files: `concat:`, `subfile`, `cache:`, `pipe:`, `unix:` …, and local files named by a playlist (HLS, DASH, concat) or another file
- formats that open several files or a device: `image2`, `lavfi`, cameras; for output `hls`, `dash`, `segment`, `tee`
- options that can name a file, such as `passlogfile`, `stats`, `x264-params`, `ca_file` and `protocol_whitelist`, and the two-pass `flags`
- `ffmpeg.load()` with files outside `libs` and `exec`

## Capabilities

The lists are read from the loaded build. A codec FFmpeg was built without (say `libopus`) is not in them, and nothing else stands in for it.

| Entry | Fields |
|---|---|
| codec | `name` (the implementation, e.g. `"libx264"`), `long_name`, `codec` (the voda codec: `h264`, `hevc`, `vp8`, `vp9`, `av1`, `mjpeg`, `aac`, `opus`, `mp3`, `flac`, `pcm_s16le`, `pcm_f32le`, `g711_alaw`, `g711_ulaw`, `png`, `webp`, `bmp`, or `"unknown"`), `id` (FFmpeg's codec name), `type` (`"video"`, `"audio"`, `"subtitle"`, …), `encoder`, `decoder`, `hardware`, `experimental`, `formats` (the voda pixel or sample formats it takes or gives, `null` when FFmpeg lists none) |
| format | `name`, `long_name`, `extensions`, `mime`, `muxer`, `demuxer` — a format that reads and writes is listed twice |

A filter object keeps the entries whose fields equal all of its keys. `codecs()` takes `type`, `codec`, `id`, `name` (strings) and `encoder`, `decoder`, `hardware`, `experimental` (booleans); `formats()` takes `name`, `muxer`, `demuxer`.

```js
ffmpeg.codecs({codec: "h264", encoder: true});   // [{name: "libx264", ...}, ...]
ffmpeg.formats({muxer: true, name: "mp4"});
```

An unknown key or a value of the wrong type throws, e.g. `codecs(): unknown filter "kind" - use encoder decoder hardware experimental type codec id name`. A missing optional library throws `not supported` with its reason, e.g. `formats(): libavformat 63 is not loaded. Tried: …`.

## Logging

FFmpeg's log goes to the voda logger with an `ffmpeg: ` prefix: its errors as errors, warnings as warnings, info and verbose as debug, debug as trace.

## Examples

| Example | Shows |
|---|---|
| [load.voda](FFmpeg/load.voda) | loading FFmpeg, its versions and what the build can encode |
| [samples.voda](FFmpeg/samples.voda) | FFmpeg frames made, filled and read by media.plugin |
| [converters.voda](FFmpeg/converters.voda) | scaling and converting frames, resampling audio into 20 ms frames |
| [codecs.voda](FFmpeg/codecs.voda) | H.264 and AAC: encoding, decoding, keyframes, a packet from bytes |
| [stream.voda](FFmpeg/stream.voda) | live streaming on loopback: an HTTP server output and a reader, a TCP receiver that waits, a timeout |
| [transcode.voda](FFmpeg/transcode.voda) | an MP4 written from generated frames and audio, read back, transcoded to Matroska and remuxed in memory |


# API: llama-cpp

plugin — import … from `"llama-cpp.plugin"` — built with `VODA_BUILD_LLAMA_PLUGIN` (on by default)

Language models in GGUF files with llama.cpp, loaded at run time. Prompts take text, images, audio and video; the samples of the other plugins can be used as they are.

```js
import {model, session} from "llama-cpp.plugin";

const m = new model("model.gguf", {mmproj: "mmproj.gguf"});
const s = new session(m, {temperature: 0.2});
s.prompt({messages: [{role: "user", content: ["What is in this picture?", frame]}]});
for (let text; null !== (text = s.next());) {
    console.log(text);
}
```

## Loading

The plugin links no llama.cpp library. It loads the installed one, once per process, by `llama.load()` or by the first use of anything that needs it.

| Where | Looked for |
|---|---|
| `load({dir})` | that folder only |
| nothing named | `VODA_LLAMA_DIR`, then `<plugin folder>/llama-cpp`, then the system library path |

All libraries come from one folder: `libggml-base`, `libggml` and `libllama` are required, and llama.cpp must be of version 1.2 or a later 1.x. `libmtmd` is optional: it reads images, audio and video, has no stable API, and is used only from llama.cpp 1.2. Without it models work with text, and `mmproj` throws with the reason.

File names: `libllama.so.1` or `libllama.so` (Linux), `libllama.1.dylib` or `libllama.dylib` (Apple), `llama.dll` or `libllama.dll` (Windows). Keep the folder as it was installed: the libraries look for each other in it.

When nothing fits it throws with every place it tried, for example `llama.cpp 1.2 is not found - give the folder of its libraries with llama.load({dir}) or VODA_LLAMA_DIR. Tried: …`. The libraries stay in the process once they are opened. A folder whose libraries open but do not work can therefore not be replaced by another one: fix it and start the process again.

## llama

| Member | Type | Behavior |
|---|---|---|
| `load([{dir}])` | function | loads llama.cpp and returns `libraries`. Once loaded, it returns again; another folder throws (`llama.cpp is loaded already …`) |
| `loaded` | boolean | whether llama.cpp is loaded; never loads it |
| `version` | string | the version of llama.cpp, e.g. `"1.2.0"` |
| `libraries` | object | the files: `ggml_base`, `ggml`, `llama`, and `mtmd`, `null` when it is not usable |
| `devices()` | function | what can compute: `[{name, description, type, memory_free, memory_total}]`; `type` is `"cpu"`, `"gpu"`, `"igpu"` or `"accelerator"`, memory in bytes |

## model

The weights of a model. Scripts and tasks of the process that open the same files with the same options share one copy in memory. It is freed when the last model object and session that use it are gone.

| Member | Behavior |
|---|---|
| `new model(path[, options])` | loads the file before it returns, and blocks the script's thread meanwhile. Without arguments: an object to open later |
| `open(path[, options])` / `openAsync()` | loads a file on the pool and returns `info`. It replaces an open model; if it fails, that one stays |
| `close()` | lets go of the model. Sessions that use it go on |
| `tokenize(text[, special])` | the tokens of a text, an `Int32Array`. `special`: `true` adds those the model wants around a text. Names of special tokens, like `<\|im_end\|>`, become those tokens |
| `detokenize(tokens)` | the text of an `Int32Array` of tokens |
| `is_open`, `path` | whether a model is open, and its file |
| `info` | `description`, `parameters`, `size` (bytes), `context` (the tokens it was trained for), `embedding`, `layers`, `vocabulary`, `chat` (it has a chat template), `vision`, `audio` (what the projector adds), `audio_rate` (Hz, 0 without audio) |
| `metadata` | the key and value pairs of the file, as strings |

| Option | Meaning |
|---|---|
| `mmproj` | the projector file that comes with a multimodal model; needed for images, audio and video |
| `gpu_layers` | how many layers the GPU computes: `-1` all (default), `0` does not use a GPU at all |

Embedding, encoder-decoder and diffusion models are refused. A file that can not be loaded throws with the reason llama.cpp gives.

For a script with folder limits the model and `mmproj` must be in `data` or `shared`, also when another script has loaded the same file, and `llama.load({dir})` takes only a folder in `libs` or `exec`.

## session

One conversation with a model. It remembers what it has read and written, so a second prompt needs only the new text. Sessions of one model can run at the same time, also in different tasks. The calls of one session run in the order they were made.

| Member | Behavior |
|---|---|
| `new session(model[, options])` | the first prompt allocates its memory |
| `prompt(input)` / `promptAsync()` | reads a prompt and returns the number of tokens it took. If it fails the session is as before |
| `next()` / `nextAsync()` | writes the next piece of the answer, always whole characters; `null` at its end or when the context is full |
| `generate([input[, options]])` / `generateAsync()` | `prompt()`, if there is an input, and the whole answer: `{text, tokens, reason}`. `reason`: `"end"` the model ended it, `"length"` `max_tokens` was reached, `"stop"` a stop text came, `"context"` the context is full. Options: `max_tokens`, and `stop`, a text or an array of texts; the answer ends before it |
| `reset()` / `resetAsync()` | forgets everything |
| `close()` / `closeAsync()` | stops a call that computes, frees its memory, lets go of the model and ends the session; later calls throw `session: closed` |
| `used`, `context` | the tokens in the context, and how many fit |

| Option | Default | Meaning |
|---|---|---|
| `context` | the model's, at most 4096 | how many tokens fit, prompts and answers together |
| `batch` | 2048 | tokens read in one step. Some vision models need an image to fit; the error says how many tokens that is |
| `threads` | half the CPU threads | CPU threads for the text, 1..512; images, audio and video always use the default |
| `temperature` | 0.8 | how random the answer is; 0 always takes the most likely token |
| `top_k`, `top_p`, `min_p` | 40, 0.95, 0.05 | leave out unlikely tokens: keep the `top_k` best (0: all), those that make up `top_p` of the probability, those with `min_p` of the best one's |
| `repeat_penalty`, `repeat_last` | 1, 64 | above 1, tokens of the last `repeat_last` are less likely |
| `seed` | random | the same seed gives the same answer |
| `grammar` | none | a GBNF grammar with a rule named `root` that each answer must follow, e.g. for JSON |

## Prompts

`prompt()` and `generate()` take one part, an array of parts, or a chat.

| Part | Is |
|---|---|
| a string | text |
| a video sample | an image, of any pixel format; its rotation, color space and range are applied |
| an audio sample | a sound, of any format, rate and number of channels; it is mixed to mono |
| an array of video samples | a video. The samples need increasing `time`s |
| an array of audio samples | the chunks of one recording, all of one rate |
| an ArrayBuffer, typed array or voda buffer | the bytes of a JPEG, PNG, GIF, BMP, WAV, MP3 or FLAC file |

Inside an array of parts a video or recording is an array of its own: `[[frame1, frame2], "What happens?"]`. The sound of a video is not part of it; pass it as a separate part. Samples are read later, on the pool: do not change them after the call.

A chat is `{messages: [{role, content}, …], template?}`, where `content` is a part or an array of parts. It is written as the model was trained to read it, with the template in its file. llama.cpp recognizes the templates of common models and does not run others: for those pass the name of a similar one as `template`, like `"chatml"` or `"llama3"`, or write the prompt as text.

```js
const s = new session(m, {context: 16384});
const answer = await s.generateAsync({messages: [
    {role: "system", content: "Answer in one sentence."},
    {role: "user", content: [frames, "What happens in this video?"]},
]}, {max_tokens: 200});
```

A prompt that does not fit throws before anything is read, e.g. `session: the prompt has 5200 tokens, but only 4096 of 4096 are free - use a larger "context", fewer frames, or reset()`. Some models can not take back a prompt that failed halfway; the next call then asks for `reset()`.

## Live feeds

A camera, a microphone, a stream or a file that is being decoded gives samples one after the other. Give the session what belongs together, for example a frame and the sound of one second, with `promptAsync()` or `generateAsync()`: the script can go on reading meanwhile.

- A session remembers everything, so a feed fills its context. `reset()` before each prompt when they stand for themselves; otherwise compare `used` with `context`.
- Every frame costs tokens and time. Pick a few per second; models are not trained for more.
- Speech is understood best in pieces of some seconds. A word cut in two is lost.

## GPU and memory

By default all layers are computed on the GPU, if llama.cpp was built for one. Images, audio and video are then encoded there as well. With `gpu_layers: 0` the GPU is left alone; numbers between put a part of a model on it that does not fit as a whole. `llama.devices()` says how much memory is free.

The weights are the largest part of the memory. They are freed when the model and its sessions are closed. Without `close()` that happens when the objects are collected, which can be late: close what uses a GPU.

Answers on a GPU can differ in a word from those on a CPU, also with `temperature: 0`: the numbers are rounded differently.

## Logging

llama.cpp's log goes to the voda logger with a `llama.cpp: ` prefix. Errors that a call reports are in its exception, and in the log as debug like the warnings; the rest is trace.

## Examples

| Example | Shows |
|---|---|
| [load.voda](llama-cpp/load.voda) | loading llama.cpp, its devices, the facts about a model and its tokens |
| [text.voda](llama-cpp/text.voda) | an answer piece by piece, as a whole, and one that follows a grammar |
| [media.voda](llama-cpp/media.voda) | an image, a video, a recording and a media file in a prompt |
| [film.voda](llama-cpp/film.voda) | a live feed: questions about each second of a film while it is decoded |


# API: WebRtc

plugin — import … from `"WebRtc.plugin"` — built with `VODA_BUILD_WEBRTC_PLUGIN` (on by default) when the prebuilt WebRTC is found at `VODA_WEBRTC_DIR`

WebRTC (M160) peer connections that send and receive voda samples, and data channels. Video and audio go in and out as `video_sample` / `audio_sample` objects of any plugin (media `libyuv`, FFmpeg, a microphone); the codecs are WebRTC's own, or those of a codec factory such as `ffmpeg.codec_factory()`.

## A connection

WebRTC has no client and server: both ends are a `peer`. One makes the offer, the other answers it, and each sends its ICE candidates to the other. How the offer, the answer and the candidates travel (signaling) is up to the application — a WebSocket, HTTP, anything; see [signaling.voda](WebRtc/signaling.voda).

```js
import {peer} from "WebRtc.plugin";

const pc = new peer({ice_servers: [{urls: "stun:stun.l.google.com:19302"}]});
const video = pc.add_video();                    //  video.write(sample)
const chat = pc.data_channel("chat");

send_to_other_side(pc.offer());                  //  the offering side
pc.set_remote(await answer_from_other_side());

for (let ev; null !== (ev = await pc.eventAsync());) {
    if ("candidate" === ev.type) send_to_other_side(ev.candidate);
    if ("track" === ev.type) read_frames(ev.track);         //  what the other side sends
}
```

The answering side does `pc.set_remote(offer)`, then sends `pc.answer()` back. Every call that waits has two forms: `name()` suspends the calling script until it is done, and `nameAsync()` returns a Promise.

## peer

`new peer(options?, codec_factory?)`

| Option | Value |
|---|---|
| `ice_servers` | `[{urls, username?, credential?}]`: STUN and TURN servers; `urls` is a string or an array of them (`"stun:host:3478"`, `"turn:host:3478?transport=udp"`). Default: none (host candidates only). |
| `ice_transport_policy` | `"all"` (default) or `"relay"` (TURN only) |
| `port_range` | `[min, max]`: the local UDP/TCP ports to use |

`codec_factory` (optional) is an object that makes codecs on demand, for example `ffmpeg.codec_factory({...})`. The codecs it names are used and offered first; WebRTC's own codecs serve the rest. See Codecs.

| Member | Description |
|---|---|
| `add_video(options?)` | a new track that sends video written to it. Options: `id` (default `"video1"`, ...), `stream` (stream id, default `"voda"`), `codecs` (the codecs to use, in order of preference: `["h264", "vp8"]`), `max_bitrate` (bits per second). |
| `add_audio(options?)` | the same for audio (`codecs`: `"opus"`, `"g711_ulaw"`, `"g711_alaw"` ...). |
| `data_channel(label, options?)` | a new data_channel. Options: `ordered` (default true), `max_retransmits` or `max_packet_life_time` (ms) for unreliable delivery, `protocol`, `negotiated` + `id` (both sides create it with the same id, no event). |
| `offer()` / `offerAsync()` | makes an offer and sets it as the local description: `{type: "offer", sdp}`. Needs the `"stable"` signaling state. |
| `answer()` / `answerAsync()` | answers the remote offer: `{type: "answer", sdp}`. Needs `set_remote(offer)` first. |
| `set_remote(description)` / `set_remoteAsync()` | the other side's offer or answer, `{type, sdp}`; true. |
| `add_candidate(candidate)` / `add_candidateAsync()` | a candidate of the other side, as its `"candidate"` event gave it: `{candidate, sdp_mid, sdp_mline_index}` (a browser's `sdpMid` / `sdpMLineIndex` work too). `null`: the end of candidates. true. |
| `event()` / `eventAsync()` | the next event, `null` once the peer is closed (see below). One wait at a time. |
| `stats()` / `statsAsync()` | WebRTC's statistics: an object of reports by id, each with its `type` (`"outbound-rtp"`, `"inbound-rtp"`, `"codec"`, `"candidate-pair"` ...), as in the W3C stats spec. |
| `close()` | ends the connection: tracks and channels close, waiting reads and `event()` get `null`. Also done when the peer is garbage collected. |
| `state` | `"new"`, `"connecting"`, `"connected"`, `"disconnected"`, `"failed"`, `"closed"` |
| `ice_state` | `"new"`, `"checking"`, `"connected"`, `"completed"`, `"failed"`, `"disconnected"`, `"closed"` |
| `signaling_state` | `"stable"`, `"have-local-offer"`, `"have-remote-offer"`, ... `"closed"` |
| `gathering_state` | `"new"`, `"gathering"`, `"complete"` |
| `local_description`, `remote_description` | `{type, sdp}` or null |
| `closed` | true after `close()` |

### Events

| `type` | Fields |
|---|---|
| `"candidate"` | `candidate`: `{candidate, sdp_mid, sdp_mline_index}` to send to the other side's `add_candidate()`; `null` once gathering is complete. |
| `"state"` | `state`: the new connection state (as `peer.state`). |
| `"track"` | `track`: a remote track to `read()`; `kind`, `id`, `streams`. |
| `"data_channel"` | `channel`: a data_channel the other side made; `label`. |
| `"negotiation_needed"` | tracks or channels were added (before or after an offer): make an offer to start, or a new one to renegotiate. |

Events queue up until they are read (at most 1024; the oldest go first).

## track

A local track (from `add_video()` / `add_audio()`) sends what is written to it; a remote one (a `"track"` event) gives what the other side sent. `new track()` throws.

| Member | Description |
|---|---|
| `write(sample)` | local: sends a sample at once. Video: any `video_sample`; i420 goes as it is, other formats (nv12, i422, i444, i010, argb, abgr, bgra, rgba, rgb24, raw, yuy2, uyvy, nv21, gray8) are converted. WebRTC scales frames down or drops them when the network or the CPU asks for less. Audio: any `audio_sample` (u8, s16, s32, f32, f64, planar or not), 1..8 channels, a rate that is a multiple of 100 (8000, 16000, 44100, 48000 ...); it is cut into 10 ms pieces and resampled for the codec. |
| `read()` / `readAsync()` | remote: the next sample — a `video_sample` (i420 or nv12) or an `audio_sample` (s16, 10 ms), `null` when the track ended. Samples queue up while nobody reads (8 video frames, 1 s of audio); then the oldest go, counted in `dropped`. One read at a time. |
| `close()` | local: stops sending; remote: ends the reads |
| `kind` | `"video"` or `"audio"` |
| `id` | the track id; a remote track has the id its sender gave it |
| `remote` | true for a track of the other side |
| `enabled` | settable; a disabled local track sends black frames / silence |
| `dropped` | remote samples dropped because nobody read them |
| `closed` | true after `close()` or the peer's |

## data_channel

| Member | Description |
|---|---|
| `ready()` / `readyAsync()` | true once the channel is open; rejected when it closes first |
| `send(message)` | a string is a text message; an ArrayBuffer or typed array a binary one. Throws unless open, and when the message is larger than the other side takes (usually 256 KiB) or more than 16 MiB would wait to be sent; the channel stays open. To send a lot, wait each time `buffered_amount` gets high. |
| `read()` / `readAsync()` | the next message: a string or an ArrayBuffer, `null` once closed. Messages wait until they are read (none is dropped, so read them, or the memory grows). One read at a time. |
| `close()` | closes the channel; reads get `null` |
| `label`, `protocol`, `id`, `ordered` | as created |
| `state` | `"connecting"`, `"open"`, `"closing"`, `"closed"` |
| `buffered_amount` | bytes queued to send |

## Codecs

Without a codec factory WebRTC uses its own: VP8, VP9 (libvpx), AV1 (libaom, dav1d), H264 (OpenH264, FFmpeg decoder), Opus, G.711, G.722. A codec factory puts its codecs in front: an `icodec_factory` object (`voda/objects.hpp`) that makes encoders and decoders when WebRTC needs them — per stream, and again when the size changes. FFmpeg's:

```js
import {ffmpeg} from "FFmpeg.plugin";

const codecs = ffmpeg.codec_factory({
    video_encoders: [{codec: "h264", implementation: "h264_nvenc"}],   //  the options of ffmpeg.video_encoder()
    video_decoders: [{codec: "h264"}],
    audio_encoders: [{codec: "g711_ulaw"}],
    audio_decoders: [{codec: "g711_ulaw"}],
});
const pc = new peer({}, codecs);
pc.add_video({codecs: ["h264"]});
```

Each entry takes the options of `ffmpeg.video_encoder()` … `audio_decoder()` without the stream's own (`width`, `height`, `bitrate`, `fps`, `rate`, `channels`, `format` of audio): WebRTC gives those, and changes the bitrate while it runs. Video codecs WebRTC can carry: `vp8`, `vp9`, `av1`, `h264`, `hevc`; audio: `opus`, `g711_ulaw`, `g711_alaw`. The codecs from a factory are single layer (no simulcast or SVC). `stats()` names the implementation in use: `encoderImplementation: "voda:h264_nvenc"`. A codec the factory cannot open (a GPU encoder without its GPU) makes WebRTC fall back to its own.

Audio written before the peer is `"connected"` is not sent. With G.711 a silent or constant signal goes as comfort noise (a few packets a second); a remote track still gives samples then (concealment), so check `stats()`' `packetsReceived` to see what really arrived.

## Errors

Bad options and calls in the wrong state throw at once, naming what is wrong and what to do: `peer: unknown option "stun" - use ice_servers, ice_transport_policy, port_range`, `peer.answer: the signaling state is "stable" - set_remote(offer) first`, `data_channel.send: "chat" is connecting - wait for ready() / readyAsync() before sending`, `track.write: audio at 22050 Hz with 1 channels - the rate must be a multiple of 100 ...`. WebRTC's own failures (an SDP it does not take, a candidate it refuses) reject with WebRTC's message. WebRTC's warnings go to the voda log.

## Examples

- [loopback.voda](WebRtc/loopback.voda) — two peers in one script: video, audio and a data channel
- [signaling.voda](WebRtc/signaling.voda) — signaling over a WebSocket: the server side answers, the client side offers
- [ffmpeg_h264.voda](WebRtc/ffmpeg_h264.voda) — H264 from FFmpeg (libx264 or NVENC) through a codec factory



# API: skia

plugin — import … from `"skia.plugin"` — built with `VODA_BUILD_SKIA_PLUGIN` and the prebuilt Skia m160 archives (`VODA_SKIA_DIR`)

2D drawing on video samples with Skia's CPU raster backend: a `canvas` draws shapes, paths, images and text with a `paint` on a video sample of any format - straight into the memory of an `argb`, `abgr` or `gray8` sample, through a layer for the other RGB layouts and for YUV (see YUV samples); shaders, filters and path effects change how. Text is shaped with HarfBuzz and laid out with Skia's paragraph module. A `recorder` records draw calls into a `picture` to replay on every frame.

```
import {canvas, paint, path, shader} from "skia.plugin";

const c = canvas.create({width: 320, height: 180});
c.clear("white");
const blue_to_purple = shader.linear([100, 30], [220, 150], ["#3366cc", "#9c27b0"]);
c.draw_circle([160, 90], 60, {shader: blue_to_purple});
c.draw_rect([20, 20, 120, 60], new paint({color: "crimson", style: "stroke", stroke_width: 4}));
const frame = c.end();      //  a read-only abgr sample, ready to encode or send
```

## Values

Geometry and colors are plain JS values. Numbers must be finite; every error names the call and the argument, e.g. `canvas.draw_rect: rect must be finite`.

| Value | Forms |
|---|---|
| point | `[x, y]` |
| rect | `[left, top, right, bottom]` or `{x, y, w, h}`; right/bottom not less than left/top, w/h not negative |
| rounded rect | `{rect, r}` (`r` a number or `[rx, ry]`), `{rect, rx, ry}` or `{rect, radii: [top_left, top_right, bottom_right, bottom_left]}` |
| matrix | 6 numbers `[a, b, c, d, e, f]` as in DOMMatrix (`x' = a·x + c·y + e`, `y' = b·x + d·y + f`), 9 numbers (3×3, row-major) or 16 (4×4, row-major) |
| color | `0xAARRGGBB`, `"#rgb"`, `"#rgba"`, `"#rrggbb"`, `"#rrggbbaa"`, `"rgb(r, g, b)"`, `"rgba(r, g, b, a)"` (0..255 or percentages, alpha 0..1), a CSS color name, `"transparent"`, or `[r, g, b]` / `[r, g, b, a]` floats 0..1 |
| paint | a `paint` object or its options as a plain object: `c.draw_rect(r, {color: "red"})` |

## canvas

A canvas draws on plane 0 of a writable sample, in place. `argb` (B,G,R,A in memory), `abgr` (R,G,B,A) and `gray8` (colors drawn as luma) are supported; other formats throw `not supported yet`. `new canvas()` throws: use the static functions.

| Member | Returns | Behavior |
|---|---|---|
| `canvas.open(sample, {alpha?, apply_rotation?, mode?, bounds?, converter?})` | canvas | a canvas over a writable video sample of any format; `mode`, `bounds` and `converter` are for YUV samples (see YUV samples). `alpha`: `"unpremul"` (default - voda samples hold straight alpha, and the canvas writes straight alpha back), `"opaque"` (faster when alpha is unused; leaves it at 255) or `"premul"`. `apply_rotation: true` draws in display coordinates of a rotated sample (90 turns clockwise; `width`/`height` are the displayed ones). A read-only sample throws `the sample is read only - copy it first`; a sample that has an open canvas throws `already has an open canvas` |
| `canvas.create({width, height, format?})` | canvas | a new sample (1..16384 pixels a side, `"abgr"` by default, any format: RGB starts transparent, YUV black) and its canvas |
| `canvas.overlay(sample, picture, {matrix?, paint?, cache?, apply_rotation?})`, `overlayAsync(...)` | sample | one call per frame: opens the sample (a YUV one in overlay mode, bounded by the picture's bounds through `matrix`), draws the picture (`cache` on by default) and ends it. Bounds outside the sample throw `bounds are outside the sample` |
| `canvas.copy(sample, options?)` | canvas | a writable copy of a (read-only) sample of any format, time and duration included, and its canvas; options as in `canvas.open` |
| `end()`, `endAsync()` | sample / picture | finishes drawing and returns the sample (a recorder's canvas returns its `picture`). A sample made by `create`/`copy` becomes read-only, so it can be shared or sent; an opened sample stays as it was. The canvas can not be used after this. For a YUV or `bgra`/`rgba`/`rgb24`/`raw` sample, end writes the layer back into the sample: `endAsync()` does it off the script thread, and the sample stays claimed (no new canvas on it) until the promise resolves |
| `sample`, `width`, `height` | | the sample and the drawing size |
| `save()`, `save_layer({bounds?, paint?})`, `restore()`, `restore_to(count)`, `save_count` | | the matrix/clip stack; `save` and `save_layer` return the count before the save. A layer is blended with its paint's alpha and blend mode on restore |
| `translate(x, y)`, `scale(sx, sy?)`, `rotate(degrees, cx?, cy?)`, `skew(sx, sy)`, `concat(m)`, `set_matrix(m)`, `reset_matrix()`, `matrix` | | the current transform; `matrix` reads it as 9 numbers |
| `clip_rect(rect, op?, anti_alias?)`, `clip_rrect(rrect, op?, anti_alias?)`, `clip_path(path, op?, anti_alias?)`, `clip_bounds` | | `op`: `"intersect"` (default) or `"difference"`; `anti_alias` defaults to true. `clip_bounds` is the clip in local coordinates, conservative (one pixel out) |
| `clear(color)`, `draw_color(color, blend_mode?)`, `draw_paint(paint)` | | fill the whole clip: `clear` replaces the pixels, `draw_color` blends (`"src_over"` by default) |
| `draw_line(p0, p1, paint)`, `draw_points(mode, points, paint)` | | `mode`: `"points"`, `"lines"` (pairs) or `"polygon"` (an open polyline) |
| `draw_rect(rect, paint)`, `draw_rrect(rrect, paint)`, `draw_drrect(outer, inner, paint)` | | |
| `draw_circle(center, radius, paint)`, `draw_oval(rect, paint)`, `draw_arc(rect, start, sweep, use_center, paint)` | | angles in degrees, clockwise from 3 o'clock |
| `draw_path(path, paint)` | | |
| `draw_image(sample, [x, y]?, {sampling?, paint?, alpha?, converter?})` | | draws a video sample at its size, see Images |
| `draw_image_rect(sample, src, dst, {sampling?, paint?, constraint?, alpha?, converter?})` | | draws the `src` rect of the sample (null: all of it) scaled into `dst`. `constraint`: `"strict"` (default - never samples outside `src`) or `"fast"` |
| `draw_image_nine(sample, center, dst, {filter?, paint?, alpha?, converter?})` | | 9-patch: the corners outside `center` (whole pixels inside the image) keep their size, the rest stretches to `dst`. `filter`: `"linear"` (default) or `"nearest"` |
| `draw_shadow(path, {z, light_pos, light_radius, ambient?, spot?, transparent?, geometric_only?, directional?})` | | the shadow of a path raised over the canvas, as in material design: `z` its height (a number, or `[a, b, c]` for `a·x + b·y + c`), `light_pos` `[x, y, z]` (with `directional: true` a direction, and `light_radius` the blur at height 1). `ambient`/`spot` colors default to 10% and 25% black. `transparent: true` for an occluder that is not opaque. The path itself is not drawn |
| `draw_text(text, [x, y], font, paint?)` | | one line shaped with HarfBuzz (kerning, ligatures, bidi, and font fallback unless the font has `system: false`), its baseline starting at `[x, y]`; anti-aliased black without a paint |
| `draw_paragraph(paragraph, [x, y]?)` | | a laid-out paragraph with its top-left at `[x, y]` (default `[0, 0]`) |
| `draw_picture(picture, {matrix?, paint?, cache?})` | | replays a recorded picture; the paint's alpha, color filter and blend apply to it as a whole. `cache: true` draws the picture's raster instead - made once per picture (any script, any thread) and copied when the transform is a whole-pixel move (else it replays). A cached picture is one image, like a layer: its blend modes mix with each other, not with the pixels under it; draws outside its bounds are cut; edges can differ from a replay by a few levels |
| `draw_vertices({positions, mode?, colors?, tex_coords?, indices?, blend?}, paint)` | | a triangle mesh: `mode` `"triangles"` (default), `"strip"` or `"fan"`; 3..65536 points; one color and/or texture point per position; `indices` pick positions. `colors` mix with the paint's shader (read at `tex_coords`) by `blend` (default `"modulate"`) |
| `draw_atlas(sample, xforms, tex, {colors?, blend?, sampling?, cull?, paint?, alpha?, converter?})` | | many sprites from one image in one call: for each `[scos, ssin, tx, ty]` transform, the matching `tex` rect of the image; `colors` tint each sprite by `blend` (default `"modulate"`) |

A canvas belongs to the script that made it. Drawing on a sample that was made read-only while the canvas was open throws: `end()` the canvas first.

## YUV and other formats

`bgra`, `rgba`, `rgb24` and `raw` samples are copied into an RGBA layer at open and back at end (`rgb24`/`raw` have no alpha: it is dropped). A YUV sample (`i420`, `i422`, `i444`, `nv12`, `nv21`, `yuy2`, `uyvy`, `i010`, `i210`, `i410`, `p010`) is drawn in one of two modes:

| mode | How | Use it for |
|---|---|---|
| `"overlay"` (default without a converter, or with `bounds`) | draws into a transparent layer the size of `bounds` (the whole frame by default, grown to whole chroma blocks) and blends it into the planes at end: RGB to YUV with the sample's `color_space` and `color_range` (BT.601 when untagged, limited unless `"full"`), alpha blended into luma per pixel and into chroma per block. Draw calls see a transparent layer, not the video: `clear`, blend modes and `draw_image` of the frame itself do not read it | live video: a 960x120 lower third on a 1080p frame takes about 0.2 ms (x86_64) |
| `"convert"` (default with `converter`) | the whole frame through `converter` (media.plugin's `libyuv.converter()`, FFmpeg's swscale) to `abgr`, drawn, and back at end | drawing that needs the picture under it - blend modes, filters reading the background. Two full-frame conversions; chroma is resampled twice |

```
const r = recorder.begin([96, 860, 1056, 980]);           //  once
r.draw_rrect({rect: [96, 860, 1056, 980], r: 16}, {color: "rgba(10, 30, 80, 0.8)"});
const lower_third = r.end();

await canvas.overlayAsync(frame, lower_third);              //  every i420/nv12/p010 frame
```

`bounds` are in the canvas' coordinates (the displayed ones with `apply_rotation`). `alpha` does not apply to an overlay layer.

## recorder / picture

| Call | Returns | Notes |
|---|---|---|
| `recorder.begin(bounds)` | canvas | a canvas that records instead of drawing; `bounds` (a non-empty rect) is the picture's cull rect. Its `end()` returns the `picture` |
| `bounds`, `op_count` | rect / number | the cull rect; about how many draw calls it holds |
| `to_sample({width?, height?, format?})` | sample | the cull rect drawn into a new read-only `"abgr"` (or `"argb"`) sample, scaled to `width` x `height` (the bounds' size by default) |
| `object`, `picture.from(object)` | object / picture | a picture is immutable: its native object (`"skia.picture"`) can be sent to other scripts and tasks, and replayed there |

## paint

`new paint({color, alpha, style, stroke_width, stroke_cap, stroke_join, stroke_miter, anti_alias, blend_mode, dither})` - every option is also a read/write property. Defaults: opaque black, `"fill"`, anti-aliased. `copy()` returns an independent paint.

| Property | Values |
|---|---|
| `color` | any color; reads back as `0xAARRGGBB` |
| `alpha` | 0..1, applied after `color` |
| `style` | `"fill"`, `"stroke"`, `"stroke_and_fill"` |
| `stroke_width`, `stroke_miter` | ≥ 0; width 0 is a one-pixel hairline |
| `stroke_cap` | `"butt"`, `"round"`, `"square"` |
| `stroke_join` | `"miter"`, `"round"`, `"bevel"` |
| `blend_mode` | Skia's 29 modes: `clear src dst src_over dst_over src_in dst_in src_out dst_out src_atop dst_atop xor plus modulate screen overlay darken lighten color_dodge color_burn hard_light soft_light difference exclusion multiply hue saturation color luminosity` |
| `anti_alias`, `dither` | true / false |
| `shader`, `color_filter`, `image_filter`, `path_effect` | an effect object, or `null` for none; read back as a new object for the same effect |
| `mask_filter` | `{blur: {sigma, style?, respect_ctm?}}` or `null`: blurs the shape's coverage. `style`: `"normal"` (default), `"solid"` (blur outside only, solid inside), `"outer"` (outside only), `"inner"` (inside only). `respect_ctm` (default true) scales the blur with the canvas matrix. Read back as the value that was set |

## Images

Every image argument is a video sample. `argb`, `abgr` and `gray8` samples are drawn from their own memory without a copy; Skia holds the sample until it is done with it (an image shader keeps it as long as the shader lives). Other formats need `converter`, an `ivideo_converter` such as media.plugin's `libyuv.converter()`, which makes an `abgr` copy each call - convert once yourself (`libyuv.convert(sample, {format: "abgr"})`) when the same picture is drawn every frame. `alpha` is as in `canvas.open`: straight (`"unpremul"`) by default. Files are read and written with media.plugin's `image`: `c.draw_image(image.open("logo.png").sample(), [20, 20])`.

`sampling`: `"nearest"`, `"linear"` (default), `"mipmap"` (linear between mipmap levels - for strong downscaling), `"cubic"` (Mitchell) or `"catmull_rom"`.

A writable sample drawn as an image is read as it is at drawing time - and an image shader over it sees later changes. Freeze or copy it to be sure.

## shader

Colors for a paint instead of its `color`. Immutable: made once and reused on any paint, canvas and script. `new shader()` throws. `tile` is `"clamp"` (default), `"repeat"`, `"mirror"` or `"decal"` (transparent outside); `matrix` maps the shader's space to the canvas.

| Factory | Behavior |
|---|---|
| `shader.linear(p0, p1, colors, stops?, tile?, matrix?)` | a gradient from `p0` to `p1`. `colors`: 2 or more colors; `stops`: as many numbers, 0..1 ascending (evenly spaced when absent or null) |
| `shader.radial(center, radius, colors, stops?, tile?, matrix?)` | a circular gradient |
| `shader.conical(c0, r0, c1, r1, colors, stops?, tile?, matrix?)` | a gradient between two circles (Canvas 2D `createRadialGradient`) |
| `shader.sweep(center, start?, end?, colors, stops?, tile?, matrix?)` | a gradient around the center, clockwise from `start` to `end` degrees (0 and 360 by default; 0 is 3 o'clock) |
| `shader.image(sample, {tile_x?, tile_y?, sampling?, matrix?, alpha?, converter?})` | a sample as a pattern |
| `shader.color(color)` | one color |
| `shader.blend(mode, dst, src)` | two shaders blended with a blend mode |
| `shader.noise({type?, base_frequency?, octaves?, seed?})` | Perlin noise: `type` `"fractal"` (default) or `"turbulence"`, `base_frequency` a number or `[fx, fy]` (0.05), `octaves` 1..32 (2) |

## color_filter

Changes each color drawn with a paint (or, as `image_filter.color_filter`, a layer). Immutable; `new color_filter()` throws.

| Factory | Behavior |
|---|---|
| `color_filter.matrix(m)` | 20 numbers, a row-major 4×5 matrix over straight r, g, b, a in 0..1; the fifth column adds (0..1 units) |
| `color_filter.blend(color, mode)` | blends a color over every pixel |
| `color_filter.compose(outer, inner)` | `inner` first, then `outer` |
| `color_filter.table(t)` | lookup tables of 256 numbers 0..255: one array for r, g and b, or `{a?, r?, g?, b?}` |
| `color_filter.srgb_to_linear()`, `linear_to_srgb()` | the sRGB transfer curve and its inverse |
| `color_filter.grayscale()`, `sepia()`, `brightness(amount)` | BT.709 luma, a sepia tone, and adding `amount` (-1..1) to r, g and b |

## image_filter

Filters everything a paint draws as one picture: on a draw call, or on a layer (`c.save_layer({paint: {image_filter}})` ... `c.restore()`). `input` is another image filter applied first (null: what is drawn). Immutable; `new image_filter()` throws.

| Factory | Behavior |
|---|---|
| `image_filter.blur(sigma_x, sigma_y?, input?, tile?)` | Gaussian blur (`sigma_y` defaults to `sigma_x`; `tile` `"decal"` by default) |
| `image_filter.drop_shadow(dx, dy, sigma_x, sigma_y, color, {only?, input?})` | a blurred, offset shadow under the picture; `only: true` draws the shadow alone |
| `image_filter.offset(dx, dy, input?)` | moves the picture |
| `image_filter.color_filter(filter, input?)` | a color filter on the picture |
| `image_filter.compose(outer, inner)`, `image_filter.merge([filters])` | one after the other; several drawn over each other |
| `image_filter.dilate(rx, ry?, input?)`, `erode(rx, ry?, input?)` | grows / shrinks shapes (max / min of each channel within the radii) |
| `image_filter.matrix(m, sampling?, input?)` | transforms the picture |
| `image_filter.image(sample, {src?, dst?, sampling?, alpha?, converter?})`, `image_filter.shader(shader)` | a sample or a shader as the picture (sources: they ignore what is drawn) |

## path_effect

Changes a path's geometry before it is stroked or filled. Immutable; `new path_effect()` throws.

| Factory | Behavior |
|---|---|
| `path_effect.dash(intervals, phase?)` | dashes: an even count of on/off lengths, starting `phase` into them |
| `path_effect.corner(radius)` | rounds sharp corners |
| `path_effect.discrete(length, deviation, seed?)` | breaks the path into `length` segments moved randomly by up to `deviation` (hand-drawn look) |
| `path_effect.trim(start, stop, inverted?)` | keeps the part between two fractions (0..1) of each contour, or everything else |
| `path_effect.path_1d(path, advance, phase?, style?)` | stamps `path` every `advance` along the path; `style` `"translate"` (default), `"rotate"` or `"morph"` |
| `path_effect.compose(outer, inner)`, `path_effect.sum(a, b)` | one after the other; both drawn |

## path

`new path()` starts an empty path. Drawing calls take numbers: `move_to(x, y)`, `line_to(x, y)`, `quad_to(x1, y1, x2, y2)`, `conic_to(x1, y1, x2, y2, weight)`, `cubic_to(x1, y1, x2, y2, x3, y3)`, `arc_to(x1, y1, x2, y2, radius)` (tangent arc, as Canvas 2D) or `arc_to(rx, ry, rotation, large, sweep, x, y)` (SVG arc), `close()`; `r_move_to`, `r_line_to`, `r_quad_to`, `r_conic_to`, `r_cubic_to`, `r_arc_to` take offsets from the last point.

| Member | Returns | Behavior |
|---|---|---|
| `add_rect(rect)`, `add_rrect(rrect)`, `add_oval(rect)`, `add_circle(center, radius)`, `add_arc(rect, start, sweep)`, `add_poly(points, close = true)`, `add_path(path, matrix?)` | | add closed contours (or another path) |
| `fill_type` | string | `"winding"` (default), `"even_odd"`, `"inverse_winding"`, `"inverse_even_odd"` |
| `bounds` | rect | the bounds of the points (control points included) |
| `contains(point)` | bool | whether the point is inside, by the fill type |
| `transform(matrix)` | | transforms the path in place |
| `copy()` | path | an independent copy |
| `to_svg()`, `path.from_svg(text)` | string / path | SVG path data out and in; bad data throws `not SVG path data` |
| `path.op(a, b, op)` | path | boolean operation: `"union"`, `"intersect"`, `"difference"` (a minus b), `"reverse_difference"`, `"xor"` |
| `stroke(paint)` | path | the outline the paint's stroke would fill |
| `measure({closed?})` | path_measure | lengths along all contours, end to end. `length`; `pos_tan(distance)` returns `{pos: [x, y], tan: [dx, dy]}` (null for an empty path); `segment(start, stop)` returns the piece between two distances as a path |

## Text

A `typeface` is a font file's face; a `font` is a typeface at a size, for one shaped line (`canvas.draw_text`); a `paragraph` is styled text, wrapped and aligned (`canvas.draw_paragraph`). Font lookups, shaping and layout share one process-wide font collection: the fonts registered with `font.register` first, then the system's (see Fonts). `system: false` (or `fonts: {system: false}`) uses the registered fonts only - text then looks the same on every target.

```
import {canvas, font, paragraph} from "skia.plugin";

font.register("Brand", await font.loadAsync("fonts/Brand-Bold.ttf"));
const c = canvas.create({width: 640, height: 160});
const title = new font({family: ["Brand", "sans-serif"], size: 40});
c.draw_text("Live from Sofia", [20, 60], title, {color: "#ffcc00"});

const p = await paragraph.buildAsync({align: "center", max_lines: 2, ellipsis: "…"},
    [{text: "Breaking: ", style: {weight: 700}}, "Skia lays out text with HarfBuzz and ICU."]);
await p.layoutAsync(600);
c.draw_paragraph(p, [20, 80]);
```

### typeface

Made by `font.load`, `font.register` and `font.match` (`new typeface()` throws). Read-only: `family`, `weight` (100..900), `width` (1..9, 5 is normal), `slant` (`"upright"`, `"italic"`, `"oblique"`), `glyph_count`.

### font

| Member | Returns | Behavior |
|---|---|---|
| `font.load(source, {index?})` / `font.loadAsync(...)` | typeface | a face from a file path or bytes (ArrayBuffer, typed array); `index` picks a face of a collection (.ttc). Throws/rejects `cannot read` or `not a font`. The async form reads and parses the file on the pool |
| `font.register(name, source, {index?})` | typeface | adds a face (a typeface, a path or bytes) to the process-wide collection under the family `name`, for every script |
| `font.match({family, weight?, width?, slant?, system?})` | typeface or null | the best face of the first family that exists; `family` is a name or an array in fallback order |
| `font.families({system?})` | string[] | the registered families, then the system's |
| `new font({typeface \| family, size, weight, width, slant, edging, hinting, subpixel, embolden, scale_x, skew_x, system})` | font | all optional. `size` 16 by default; `family` a name or a fallback array (a missing family throws `no font family`); none: the default face. `edging`: `"alias"`, `"antialias"` (default), `"subpixel"`; `hinting`: `"none"`, `"slight"`, `"normal"`, `"full"`; `subpixel` positioning is on by default. `system: false`: no system fallback for glyphs the font lacks |
| `size` | number | read/write, > 0 |
| `typeface` | typeface | |
| `metrics` | object | `{ascent, descent, leading, line_spacing, top, bottom, cap_height, x_height, avg_char_width, max_char_width, underline_position, underline_thickness}` - ascent and top are negative (above the baseline) |
| `measure(text)` | object | `{width, bounds}` of the shaped line: the advance and the ink bounds relative to the baseline origin |

### paragraph

`paragraph.build(style, spans)` / `paragraph.buildAsync(...)` makes a paragraph; `new paragraph()` throws. It must be laid out at a width before it is measured or drawn.

| Argument | Keys |
|---|---|
| `style` | `align` (`"left"`, `"right"`, `"center"`, `"justify"`, `"start"`, `"end"`), `direction` (`"ltr"`, `"rtl"`), `max_lines`, `ellipsis` (shown where a too long last line is cut), `height` (line height as a multiple of the size), `style` (the text style every span starts from: black, 16 px), `fonts: {system}` |
| `spans` | an array of strings, `{text, style?}` or `{placeholder: {width, height, alignment?, baseline_offset?}}` (room for an inline image; `alignment`: `"baseline"`, `"above_baseline"`, `"below_baseline"`, `"top"`, `"bottom"`, `"middle"`) |
| text style | Flutter's `TextStyle`: `color`, `background` (a color), `foreground` (a paint - overrides `color`), `family` (a name or a fallback array), `size`, `weight` (1..1000), `width` (1..9), `slant`, `letter_spacing`, `word_spacing`, `height`, `decoration` (`"underline"`, `"overline"`, `"line_through"` or an array of them), `decoration_style` (`"solid"`, `"double"`, `"dotted"`, `"dashed"`, `"wavy"`), `decoration_color`, `decoration_thickness`, `shadows` (`[{color, offset?, blur?}]`), `features` (`{liga: 0, tnum: 1}`), `locale` |

| Member | Returns | Behavior |
|---|---|---|
| `layout(width)` / `layoutAsync(width)` | | shapes and wraps the text at `width` pixels (`Infinity`: one line per hard break). The async form runs on the pool; until it settles every other use of the paragraph throws `a layout is running` |
| `width`, `height`, `longest_line`, `min_intrinsic_width`, `max_intrinsic_width`, `alphabetic_baseline`, `ideographic_baseline` | number | after a layout; before one they throw `call layout(width) first` |
| `did_exceed_max_lines` | bool | the text was cut at `max_lines` |
| `unresolved_glyphs` | number | characters no font had a glyph for |
| `line_metrics` | object[] | per line: `{start, end, end_excluding_whitespace, end_including_newline, hard_break, ascent, descent, height, width, left, baseline, line_number}`; indices count UTF-16 units |
| `rects_for_range(start, end, {height?, width?})` | object[] | `[{rect, direction}]` covering the text between two UTF-16 indices (a selection); `height`: `"tight"`, `"max"`, `"include_line_spacing_middle"`/`_top`/`_bottom`, `"strut"`; `width`: `"tight"`, `"max"` |
| `position_at([x, y])` | object | `{position, affinity}`: the text index nearest a point (a hit test) |
| `word_boundary(index)` | number[] | `[start, end]` of the word at an index |

One lock covers font lookups, shaping and layout across scripts and tasks; drawing a laid-out paragraph does not take it.

## skia

`new skia()` creates the plugin object. Skia, HarfBuzz, FreeType, ICU and the trimmed ICU data are linked into the plugin and not exported; nothing is loaded from the system except fonts (and fontconfig on Linux x86_64).

| Member | Returns | Behavior |
|---|---|---|
| `milestone()` | number | the Skia milestone the plugin is built with (160) |
| `breaks(text, type)` | number[] | the UTF-8 byte offsets where `text` may break, `0` and the end included. `type` is `"line"`, `"word"`, `"grapheme"` or `"sentence"`; any other value throws `unknown break type` |
| `paragraph(text, width)` | object | lays out `text` at 16 px in the system's default font, wrapped at `width` pixels, and returns `{families, lines, height, longest_line}`: the number of font families the system has, the line count, the height and the widest line. `width` must be > 0, otherwise it throws |

## Text data

The plugin carries its own ICU data (about 730 KB): the root grapheme, word, line and sentence rules and the Thai, Lao, Khmer and Burmese dictionaries. Chinese and Japanese have no dictionary: their lines break between any two characters. Locale data, collation, converters, calendars and time zones are left out.

## Fonts

| Target | Fonts from |
|---|---|
| Linux x86_64 | fontconfig |
| Linux arm64 / arm | the files in `/usr/share/fonts` |
| Android | `/system/fonts` (`fonts.xml`) |
| macOS, iOS | CoreText |
| Windows | DirectWrite |

Without system fonts (or with `system: false`) only registered fonts are used; text with no font at all still lays out, with empty glyphs counted in `unresolved_glyphs`.

For a script with folder limits font files must be in `data` or `shared`. The fonts of the system stay usable.

## Examples

| Script | Shows |
|---|---|
| [shapes.voda](skia/shapes.voda) | shapes, paths, a path operation and a transform, saved as `shapes.png` with media.plugin |
| [effects.voda](skia/effects.voda) | gradients, an image pattern, filters, a dashed path, a blurred shadow and a card shadow, saved as `effects.png` |
| [live.voda](skia/live.voda) | graphics on live video: a clip decoded with FFmpeg.plugin, a recorded lower third and a running timecode blended into every YUV frame off the script thread, encoded again to `live.mp4` |
| [overlay.voda](skia/overlay.voda) | a recorded lower third blended on an `i420` frame (overlay with bounds), saved as `overlay.png` |
| [text.voda](skia/text.voda) | a shaped title, a styled, centered paragraph cut at three lines with an ellipsis, saved as `text.png`; line and Thai word breaks |


# API: leveldb

plugin — import … from `"leveldb.plugin"`

LevelDB key/value storage with Snappy compression. LevelDB is downloaded and built by the plugin's own CMakeLists and linked statically. Snappy is built in `third_party/` and linked statically into the plugin.

## Import

```
import {leveldb, snapshot, iterator, destroy, repair, version} from "leveldb.plugin";
```

`version` is the LevelDB version (`"1.23"`). `leveldb`, `snapshot` and `iterator` are constructors; `destroy` and `repair` are module functions.

## leveldb

`new leveldb([path[, options]])` opens the database when a path is given. With no path it creates a closed wrapper; call `open()` or `openAsync()` later. The old diagnostic surface (`Buf`, `Bool`, `Int8`, `Info`, `echo()`) is kept for the shared stress scripts.

### Properties

| Member | Type | Behavior |
|---|---|---|
| `isOpen` | boolean | true while a database is open |
| `path` | string | the open database path, or `""` when closed |

### Lifecycle

| Member | Returns | Behavior |
|---|---|---|
| `open(path[, options])` | boolean | open or replace the open database |
| `openAsync(path[, options])` | Promise<boolean> | open on a pool thread |
| `close()` | boolean | drop this wrapper's handle; pending async calls keep the database alive until they finish |
| `closeAsync()` | Promise<boolean> | close on a pool thread |

LevelDB keeps a `LOCK` file. To reopen the same path, `close()` (or `closeAsync()`) first; opening a different path replaces the handle after the new database opens.

### Single key operations

| Member | Returns | Behavior |
|---|---|---|
| `put(key, value[, options])` | boolean | write one value |
| `putAsync(key, value[, options])` | Promise<boolean> | write on a pool thread |
| `get(key[, options])` | any \| undefined | read one value; a missing key reads as `undefined` |
| `getAsync(key[, options])` | Promise<any \| undefined> | read on a pool thread |
| `del(key[, options])` | boolean | delete one key (a missing key is not an error) |
| `delAsync(key[, options])` | Promise<boolean> | delete on a pool thread |
| `has(key[, options])` | boolean | true when the key exists |
| `hasAsync(key[, options])` | Promise<boolean> | existence check on a pool thread |

### Batches and ranges

| Member | Returns | Behavior |
|---|---|---|
| `batch(operations[, options])` | boolean | one atomic WriteBatch |
| `batchAsync(operations[, options])` | Promise<boolean> | batch on a pool thread |
| `entries([start[, end[, options]]])` | Array<{key, value}> | ordered range; `end` is exclusive |
| `entriesAsync([start[, end[, options]]])` | Promise<Array<{key, value}>> | range on a pool thread |

`operations` is an array of `{type: "put", key, value}` or `{type: "del", key}`. `entries` options are `{reverse: boolean, limit: number}`.

### Maintenance

| Member | Returns | Behavior |
|---|---|---|
| `getProperty(name)` | string | LevelDB property such as `"leveldb.stats"`; `""` when unknown |
| `getPropertyAsync(name)` | Promise<string> | property on a pool thread |
| `getApproximateSizes([start[, end]])` | number | approximate file-system bytes used by the range |
| `getApproximateSizesAsync([start[, end]])` | Promise<number> | sizes on a pool thread |
| `compactRange([start[, end]])` | boolean | compact the range, or the whole database with no bounds |
| `compactRangeAsync([start[, end]])` | Promise<boolean> | compaction on a pool thread |

### Module functions

| Member | Returns | Behavior |
|---|---|---|
| `destroy(path[, options])` | boolean | delete a closed database's files; the directory itself is left in place |
| `destroyAsync(path[, options])` | Promise<boolean> | destroy on a pool thread |
| `repair(path[, options])` | boolean | repair a database that failed to open |
| `repairAsync(path[, options])` | Promise<boolean> | repair on a pool thread |

## Keys and values

A key is a string or an `ArrayBuffer`. Binary keys come back as `ArrayBuffer` from `entries` and `iterator.key`; valid UTF-8 keys come back as strings.

A value is a string, an `ArrayBuffer`, a JSON value (object, array, number, boolean or `null`), or `undefined`/`null` (stored as null). Values keep their type: a buffer comes back as an `ArrayBuffer`, JSON comes back as JSON, and numbers keep integer/float shape.

Values written by this plugin carry a small type marker. A database written by another LevelDB tool can still be read: untagged values come back as strings when they are valid UTF-8, otherwise as `ArrayBuffer`s.

## Folder limits

For a script with folder limits databases go in `data`, and relative names start there. A database cannot be in `shared`: leveldb writes into its folder even when it only reads. One database has one opener, so give each user a long-lived script that owns it.

## Options

`new leveldb(path, options)`, `open()`, `destroy()` and `repair()` accept the same object. Numeric options must fit their integer type; byte sizes must fit the platform's size range.

| Option | Default | Behavior |
|---|---|---|
| `createIfMissing` | `true` | create the database when the directory has none |
| `errorIfExists` | `false` | fail when the database already exists |
| `paranoidChecks` | `false` | aggressive internal checking |
| `writeBufferSize` | `4194304` | memory table size before a flush |
| `maxOpenFiles` | `1000` | open file budget |
| `blockSize` | `4096` | uncompressed block size |
| `blockRestartInterval` | `16` | keys between restart points |
| `maxFileSize` | `2097152` | bytes per table file |
| `reuseLogs` | `false` | append to existing manifest and logs on open |
| `compression` | `"snappy"` | `"snappy"`, `"none"`, or a boolean |
| `cacheSize` | `0` | LRU block cache bytes; 0 uses LevelDB's 8 MiB default |
| `bloomBits` | `0` | Bloom filter bits per key; 0 disables the filter |

`put`, `del` and `batch` take `{sync: boolean}`. `get`, `has` and `entries` take `{verifyChecksums: boolean, fillCache: boolean}`; `entries` additionally takes `{reverse, limit}`.

## snapshot

`new snapshot(db)` captures the current state. Reads through the snapshot keep seeing it until `release()` (or the finalizer) runs. The snapshot holds the database alive, so it is safe to close the `leveldb` wrapper first.

| Member | Returns | Behavior |
|---|---|---|
| `isValid` | boolean | false after `release()` |
| `get(key[, options])` | any \| undefined | read as of the snapshot |
| `getAsync(key[, options])` | Promise<any \| undefined> | snapshot read on a pool thread |
| `entries([start[, end[, options]]])` | Array<{key, value}> | ordered range as of the snapshot |
| `entriesAsync([start[, end[, options]]])` | Promise<Array<{key, value}>> | snapshot range on a pool thread |
| `release()` | boolean | release the LevelDB snapshot |

## iterator

`new iterator(db[, readOptions])` creates a forward/backward iterator. It is not thread safe, like LevelDB's own iterator. `key` and `value` read as `undefined` when the iterator is not valid.

| Member | Returns | Behavior |
|---|---|---|
| `valid` | boolean | true when the iterator points at a key |
| `key` | any \| undefined | current key |
| `value` | any \| undefined | current value |
| `status` | string | LevelDB status text (empty when ok) |
| `seek(key)` | boolean | first key at or after `key` |
| `seekToFirst()` | boolean | first key |
| `seekToLast()` | boolean | last key |
| `next()` | boolean | advance |
| `prev()` | boolean | go back |
| `close()` | boolean | release the iterator |

## Async

Every call that touches the database has two forms, and both run the LevelDB work on one of voda's pool threads for blocking work, so the script's own thread never blocks. The plain form suspends only the calling script until the result is there and returns it, or throws its error; the other scripts of its thread keep running. The `…Async` form returns a Promise of the same result, rejected with the error. Both are the same native call. A stop of the script while it waits ends the wait at once; the LevelDB call that has started runs to its end, and the database stays open until it has. `new leveldb(path)` opens the database on the calling thread, because a constructor cannot wait; use `open()` to open it off the thread. The iterator's `seek`, `next` and `prev` move a cursor and run on the calling thread.

The writes of one database object (`put`, `del`, `batch`, `open`, `close`) run in the order in which you make them, also when you do not await each one. Reads run at the same time as other calls: await a write before you read its value. Neighbouring writes with the same options that wait for their turn go to the disk together, so many calls with `{sync: true}` at once share one flush.

## Examples

| Script | Shows |
|---|---|
| [main.voda](leveldb/main.voda) | open, put/get/delete, close and destroy |
| [async.voda](leveldb/async.voda) | the `…Async` forms and a concurrent flood |
| [iterators.voda](leveldb/iterators.voda) | `entries` ranges and the `iterator` class |
| [snapshots.voda](leveldb/snapshots.voda) | stable reads while writes continue |
| [batch.voda](leveldb/batch.voda) | atomic multi-key writes and deletes |
| [options.voda](leveldb/options.voda) | open options, properties, sizes and compaction |


# API: sqlite

plugin — import … from `"sqlite.plugin"`

SQLite key/value storage and SQL. SQLite 3.55.0 is downloaded and built by the plugin's own CMakeLists; the plugin links it statically.

## Import

```
import {sqlite, statement, snapshot, iterator, destroy, repair, version} from "sqlite.plugin";
```

`version` is the SQLite version (`"3.55.0"`). `sqlite`, `statement`, `snapshot` and `iterator` are constructors; `destroy` and `repair` are module functions.

## sqlite

`new sqlite([path[, options]])` opens the database when a path is given. With no path it creates a closed wrapper; call `open()` or `openAsync()` later. `":memory:"` opens a private in-memory database. The diagnostic surface (`Buf`, `Bool`, `Int8`, `Info`, `echo()`) is shared with the other plugins.

### Properties

| Member | Type | Behavior |
|---|---|---|
| `isOpen` | boolean | true while a database is open |
| `inTransaction` | boolean | true between `BEGIN` and `COMMIT`/`ROLLBACK` |
| `path` | string | the open database path, or `""` when closed |

### Lifecycle

| Member | Returns | Behavior |
|---|---|---|
| `open(path[, options])` | boolean | open or replace the open database |
| `openAsync(path[, options])` | Promise<boolean> | open on a pool thread |
| `close()` | boolean | drop this wrapper's handle; pending async calls and live statements keep the database alive |
| `closeAsync()` | Promise<boolean> | close on a pool thread |

One connection is opened per `sqlite` object and the plugin serializes calls on it. SQLite's own file locking still applies to other processes. Opening a different path replaces the handle after the new database opens.

### Key/value operations

| Member | Returns | Behavior |
|---|---|---|
| `put(key, value[, options])` | boolean | write one value |
| `putAsync(key, value[, options])` | Promise<boolean> | write on a pool thread |
| `get(key[, options])` | any \| undefined | read one value; a missing key reads as `undefined` |
| `getAsync(key[, options])` | Promise<any \| undefined> | read on a pool thread |
| `del(key[, options])` | boolean | delete one key (a missing key is not an error) |
| `delAsync(key[, options])` | Promise<boolean> | delete on a pool thread |
| `has(key[, options])` | boolean | true when the key exists |
| `hasAsync(key[, options])` | Promise<boolean> | existence check on a pool thread |
| `batch(operations[, options])` | boolean | one atomic transaction of puts/deletes |
| `batchAsync(operations[, options])` | Promise<boolean> | batch on a pool thread |
| `entries([start[, end[, options]]])` | Array<{key, value}> | ordered range; `end` is exclusive |
| `entriesAsync([start[, end[, options]]])` | Promise<Array<{key, value}>> | range on a pool thread |

The key/value layer stores its rows in a `_voda_kv(key BLOB PRIMARY KEY, value BLOB)` table. `operations` is an array of `{type: "put", key, value}` or `{type: "del", key}`. `entries` options are `{reverse: boolean, limit: number}`.

Keys are strings or `ArrayBuffer`s and are ordered bytewise. Binary keys come back as `ArrayBuffer`; valid UTF-8 keys come back as strings. An omitted or `null` range bound means unbounded; an empty string is a real key.

A value is a string, an `ArrayBuffer`, a JSON value (object, array, number, boolean or `null`), or `undefined`/`null` (stored as null). Values keep their type. `put`/`del`/`batch` accept an options object for leveldb compatibility; durability is controlled by the `synchronous` open option.

Values written by this plugin carry a small type marker. A `_voda_kv` table written by another SQLite tool can still be read: untagged values come back as strings when they are valid UTF-8, otherwise as `ArrayBuffer`s.

### SQL

| Member | Returns | Behavior |
|---|---|---|
| `exec(sql[, params])` | {changes, lastInsertRowid} | run one or more statements |
| `execAsync(sql[, params])` | Promise<{changes, lastInsertRowid}> | run on a pool thread |
| `query(sql[, params])` | Array<object> | all rows of one statement |
| `queryAsync(sql[, params])` | Promise<Array<object>> | query on a pool thread |
| `queryOne(sql[, params])` | object \| undefined | first row of one statement |
| `queryOneAsync(sql[, params])` | Promise<object \| undefined> | first row on a pool thread |

`exec` runs every statement in the text, in order. Parameters are only accepted when the text holds a single statement. `changes` is the total number of rows changed by the statements, `lastInsertRowid` the last inserted rowid. A transaction is ordinary SQL: `exec("BEGIN IMMEDIATE; ...; COMMIT")`.

A transaction is connection state: a `BEGIN` in one call stays open for later calls on the same object. Do not interleave async calls with a transaction unless you want them to join it.

Parameters are either an array for `?`/`?1` placeholders, or an object for `:name`, `@name` and `$name` placeholders. Object keys may include or omit the prefix. A parameter is `null`, a boolean (stored as 0/1), a number (a whole one up to 2^53 as INTEGER, others as REAL), a string, an `ArrayBuffer` (BLOB), or a nested object/array (stored as JSON text). Every placeholder must be bound.

A row is an object keyed by column name. SQLite types map to JS: INTEGER and FLOAT become numbers, TEXT becomes a string, BLOB becomes an `ArrayBuffer`, and NULL becomes `null`. Duplicate column names collapse to the last column, like any object property.

Use `exec` or `statement.run` for writes; `query` and `queryOne` are for statements that return rows. A `RETURNING` clause works with `query`.

### Maintenance

| Member | Returns | Behavior |
|---|---|---|
| `getProperty(name)` | string | SQLite status such as `"sqlite.stats"`; `""` when unknown |
| `getPropertyAsync(name)` | Promise<string> | property on a pool thread |
| `getApproximateSizes([start[, end]])` | number | file bytes with no bounds; key/value payload bytes for a range |
| `getApproximateSizesAsync([start[, end]])` | Promise<number> | sizes on a pool thread |
| `compactRange([start[, end]])` | boolean | `VACUUM` with no bounds; `PRAGMA optimize` with bounds |
| `compactRangeAsync([start[, end]])` | Promise<boolean> | compaction on a pool thread |
| `vacuum()` | boolean | rebuild the database file |
| `vacuumAsync()` | Promise<boolean> | vacuum on a pool thread |
| `optimize()` | boolean | `PRAGMA optimize` |
| `optimizeAsync()` | Promise<boolean> | optimize on a pool thread |
| `checkpoint()` | boolean | `PRAGMA wal_checkpoint(TRUNCATE)` |
| `checkpointAsync()` | Promise<boolean> | checkpoint on a pool thread |

Property names: `sqlite.version`, `sqlite.pageCount`, `sqlite.pageSize`, `sqlite.freelist`, `sqlite.journalMode`, `sqlite.synchronous`, `sqlite.cacheSize`, `sqlite.integrityCheck` and `sqlite.stats`.

### Module functions

| Member | Returns | Behavior |
|---|---|---|
| `destroy(path[, options])` | boolean | delete a closed database's file and its `-wal`, `-shm` and `-journal` files |
| `destroyAsync(path[, options])` | Promise<boolean> | destroy on a pool thread |
| `repair(path[, options])` | boolean | open a closed database, run `PRAGMA integrity_check`, rebuild damaged indexes from their tables and run `VACUUM`. Damaged tables cannot be repaired: it throws and changes nothing |
| `repairAsync(path[, options])` | Promise<boolean> | repair on a pool thread |

Maintenance calls that rebuild the file (`VACUUM`, `compactRange()` with no bounds, `repair`) must run outside a transaction.

## Folder limits

For a script with folder limits databases are in `data`, and relative names start there. With `readOnly` a database can be in `shared` too. SQLite writes nothing there, so a WAL database can be read from `shared` only while a script without limits has it open; use `journalMode: "delete"` for a file that is only read. `":memory:"` works as usual.

SQL can open files as well, so these statements are refused: `ATTACH` of a file (`":memory:"` works), `VACUUM INTO` and `PRAGMA temp_store_directory`. `file:` names with `uri` are refused.

## Options

`new sqlite(path, options)`, `open()`, `destroy()` and `repair()` accept the same object. Numeric options outside their integer range are rejected.

| Option | Default | Behavior |
|---|---|---|
| `createIfMissing` | `true` | create the database file when it does not exist |
| `readOnly` | `false` | open with `SQLITE_OPEN_READONLY` |
| `errorIfExists` | `false` | fail when the database file already exists |
| `busyTimeout` | `5000` | milliseconds to wait for a locked database. Set it here and not with `PRAGMA busy_timeout`, which also blocks the other async calls while many connections wait |
| `journalMode` | SQLite default | `"delete"`, `"truncate"`, `"persist"`, `"memory"`, `"wal"` or `"off"` |
| `synchronous` | SQLite default | `"off"`, `"normal"`, `"full"`, `"extra"` or 0..3 |
| `foreignKeys` | `false` | `PRAGMA foreign_keys` |
| `cacheSize` | SQLite default | pages, or negative KiB, as `PRAGMA cache_size` |
| `pageSize` | SQLite default | page size for a new database |
| `mmapSize` | SQLite default | memory-mapped I/O bytes |
| `tempStore` | SQLite default | `"default"`, `"file"` or `"memory"` |
| `uri` | `false` | pass `SQLITE_OPEN_URI`, so `file:` names work |

## statement

`new statement(db, sql)` prepares one SQL statement. The statement holds the database alive, so it can outlive `close()` on the `sqlite` object. It is not thread safe; each call locks it, so two calls run one after the other.

| Member | Returns | Behavior |
|---|---|---|
| `isValid` | boolean | false after `finalize()` |
| `sql` | string | the prepared text |
| `columns` | Array<string> | result column names |
| `parameterCount` | number | number of placeholders |
| `run([params])` | {changes, lastInsertRowid} | execute to completion; rows are discarded |
| `runAsync([params])` | Promise<{changes, lastInsertRowid}> | the same, as a Promise |
| `get([params])` | object \| undefined | first row |
| `getAsync([params])` | Promise<object \| undefined> | the same, as a Promise |
| `all([params])` | Array<object> | all rows |
| `allAsync([params])` | Promise<Array<object>> | the same, as a Promise |
| `reset()` | boolean | reset and clear bindings |
| `finalize()` | boolean | release the SQLite statement |

## snapshot

`new snapshot(db)` freezes the key/value table with SQLite's backup API into a private in-memory database. Reads keep seeing the state at creation while writers move the live database, and the snapshot stays readable after the `sqlite` object is closed. It copies the database, so creating one is proportional to the data size.

| Member | Returns | Behavior |
|---|---|---|
| `isValid` | boolean | false after `release()` |
| `get(key)` | any \| undefined | read as of the snapshot |
| `getAsync(key)` | Promise<any \| undefined> | snapshot read on a pool thread |
| `entries([start[, end[, options]]])` | Array<{key, value}> | ordered range as of the snapshot |
| `entriesAsync([start[, end[, options]]])` | Promise<Array<{key, value}>> | snapshot range on a pool thread |
| `release()` | boolean | release the copy |

## iterator

`new iterator(db)` creates a forward/backward cursor over the key/value table. Each step runs one small indexed query, so it does not hold a read transaction open. It is not thread safe. `key` and `value` read as `undefined` when the iterator is not valid.

| Member | Returns | Behavior |
|---|---|---|
| `valid` | boolean | true when the iterator points at a key |
| `key` | any \| undefined | current key |
| `value` | any \| undefined | current value |
| `status` | string | empty when ok; errors are exceptions |
| `seek(key)` | boolean | first key at or after `key` |
| `seekToFirst()` | boolean | first key |
| `seekToLast()` | boolean | last key |
| `next()` | boolean | advance |
| `prev()` | boolean | go back |
| `close()` | boolean | release the iterator |

## Async

Every call that touches the database has two forms, and both run the SQLite work on one of voda's pool threads for blocking work, so the script's own thread never blocks. The plain form suspends only the calling script until the result is there and returns it, or throws its error; the other scripts of its thread keep running. The `…Async` form returns a Promise of the same result, rejected with the error. Both are the same native call; prepared statements' `run`, `get` and `all` have both forms too. A stop of the script while it waits ends the wait at once; the SQLite call that has started runs to its end. `new sqlite(path)` opens the database on the calling thread, because a constructor cannot wait; use `open()` to open it off the thread. The iterator's `seek`, `next` and `prev` move a cursor and run on the calling thread.

The calls of one database object, and those of its prepared statements, run in the order in which you make them, also when you do not await each one. Constructors, iterators and snapshots do not wait for calls that are still queued.

Await every async call you need the result of. A Promise dropped without being awaited is still safe: when the script ends first its result is discarded, and the plugin stays loaded until the pool thread is done with it.

## Examples

| Script | Shows |
|---|---|
| [main.voda](sqlite/main.voda) | open, put/get/delete, close and destroy |
| [sql.voda](sqlite/sql.voda) | `exec`, `query`, parameters, blobs and a transaction |
| [statements.voda](sqlite/statements.voda) | prepared statements, columns and reuse |
| [async.voda](sqlite/async.voda) | the `…Async` forms and a concurrent flood |
| [iterators.voda](sqlite/iterators.voda) | `entries` ranges and the `iterator` class |
| [snapshots.voda](sqlite/snapshots.voda) | stable reads while writes continue |
| [batch.voda](sqlite/batch.voda) | atomic multi-key writes and deletes |
| [options.voda](sqlite/options.voda) | open options, properties, sizes and maintenance |


# API: rocksdb

plugin — import … from `"rocksdb.plugin"`

RocksDB key/value storage with Snappy compression, column families, merge operators, snapshots, iterators and checkpoints. RocksDB is downloaded and built by the plugin's own CMakeLists and linked statically. Snappy is built in `third_party/` and linked statically into the plugin.

## Import

```
import {rocksdb, snapshot, iterator, destroy, repair, listColumnFamilies, version} from "rocksdb.plugin";
```

`version` is the RocksDB version the plugin was built against (`"11.14.0"`). `rocksdb`, `snapshot` and `iterator` are constructors; `destroy`, `repair` and `listColumnFamilies` are module functions. The API follows the leveldb plugin, so code moves between the two with little more than the import.

## rocksdb

`new rocksdb([path[, options]])` opens the database when a path is given. With no path it creates a closed wrapper; call `open()` or `openAsync()` later. The diagnostic surface (`Buf`, `Bool`, `Int8`, `Info`, `echo()`) is there for the shared plugin stress scripts.

### Properties

| Member | Type | Behavior |
|---|---|---|
| `isOpen` | boolean | true while a database is open |
| `isReadOnly` | boolean | true when opened with `{readOnly: true}` |
| `path` | string | the open database path, or `""` when closed |
| `sequence` | number | the latest sequence number; it moves with every write (throws when closed) |
| `columnFamilies` | Array<string> | the open column families, sorted; `[]` when closed |

### Lifecycle

| Member | Returns | Behavior |
|---|---|---|
| `open(path[, options])` | boolean | open or replace the open database |
| `openAsync(path[, options])` | Promise<boolean> | open on a pool thread |
| `close()` | boolean | drop this wrapper's handle; pending async calls, snapshots and iterators keep the database alive until they finish |
| `closeAsync()` | Promise<boolean> | close on a pool thread |

RocksDB keeps a `LOCK` file: a second read-write open of the same path fails until the first is closed. Any number of `{readOnly: true}` handles may share a path.

### Single key operations

| Member | Returns | Behavior |
|---|---|---|
| `put(key, value[, options])` | boolean | write one value |
| `putAsync(key, value[, options])` | Promise<boolean> | write on a pool thread |
| `get(key[, options])` | any \| undefined | read one value; a missing key reads as `undefined` |
| `getAsync(key[, options])` | Promise<any \| undefined> | read on a pool thread |
| `multiGet(keys[, options])` | Array<any \| undefined> | read many keys in one call; misses are `undefined` |
| `multiGetAsync(keys[, options])` | Promise<Array> | multiGet on a pool thread |
| `del(key[, options])` | boolean | delete one key (a missing key is not an error) |
| `delAsync(key[, options])` | Promise<boolean> | delete on a pool thread |
| `has(key[, options])` | boolean | true when the key exists |
| `hasAsync(key[, options])` | Promise<boolean> | existence check on a pool thread |
| `merge(key, value[, options])` | boolean | apply the merge operator (see Merge) |
| `mergeAsync(key, value[, options])` | Promise<boolean> | merge on a pool thread |

### Batches and ranges

| Member | Returns | Behavior |
|---|---|---|
| `batch(operations[, options])` | boolean | one atomic WriteBatch |
| `batchAsync(operations[, options])` | Promise<boolean> | batch on a pool thread |
| `entries([start[, end[, options]]])` | Array<{key, value}> | ordered range; `end` is exclusive |
| `entriesAsync([start[, end[, options]]])` | Promise<Array<{key, value}>> | range on a pool thread |
| `deleteRange(start, end[, options])` | boolean | delete every key in `[start, end)` with one range tombstone |
| `deleteRangeAsync(start, end[, options])` | Promise<boolean> | deleteRange on a pool thread |

`operations` is an array of `{type: "put", key, value}`, `{type: "del", key}`, `{type: "merge", key, value}` or `{type: "delRange", key, end}`. Each may carry its own `columnFamily`; operations without one use the batch options' `columnFamily`. A batch that fails to parse writes nothing. `entries` options are `{reverse: boolean, limit: number}` plus the read options.

### Column families

| Member | Returns | Behavior |
|---|---|---|
| `createColumnFamily(name[, options])` | boolean | create a family; it uses the open options with `options` on top |
| `createColumnFamilyAsync(name[, options])` | Promise<boolean> | create on a pool thread |
| `dropColumnFamily(name)` | boolean | drop a family; `"default"` cannot be dropped |
| `dropColumnFamilyAsync(name)` | Promise<boolean> | drop on a pool thread |

Every read and write takes `{columnFamily: "name"}` in its options (default `"default"`); so do `new iterator(db, options)`, `getProperty`, `getApproximateSizes`, `compactRange` and `flush`. Opening a database always opens every family it already has; families named in `columnFamilies` are created when missing. An iterator, snapshot read or async call that is using a family when it is dropped finishes normally.

### Maintenance

| Member | Returns | Behavior |
|---|---|---|
| `getProperty(name[, options])` | string | RocksDB property such as `"rocksdb.stats"` or `"rocksdb.estimate-num-keys"`; `""` when unknown |
| `getPropertyAsync(name[, options])` | Promise<string> | property on a pool thread |
| `getApproximateSizes([start[, end[, options]]])` | number | approximate bytes used by the range, memtables and files; `{includeMemtables, includeFiles}` pick the sources |
| `getApproximateSizesAsync([start[, end[, options]]])` | Promise<number> | sizes on a pool thread |
| `compactRange([start[, end[, options]]])` | boolean | compact the range, or the whole family with no bounds |
| `compactRangeAsync([start[, end[, options]]])` | Promise<boolean> | compaction on a pool thread |
| `flush([options])` | boolean | write the memtable to disk; `{wait: false}` returns without waiting |
| `flushAsync([options])` | Promise<boolean> | flush on a pool thread |
| `createCheckpoint(dir)` | boolean | an openable copy of the database in `dir`, which must not exist; files are hard-linked when possible |
| `createCheckpointAsync(dir)` | Promise<boolean> | checkpoint on a pool thread |

### Module functions

| Member | Returns | Behavior |
|---|---|---|
| `destroy(path[, options])` | boolean | delete a closed database's files |
| `destroyAsync(path[, options])` | Promise<boolean> | destroy on a pool thread |
| `repair(path[, options])` | boolean | repair a database that failed to open |
| `repairAsync(path[, options])` | Promise<boolean> | repair on a pool thread |
| `listColumnFamilies(path[, options])` | Array<string> | the families stored at `path`, sorted |
| `listColumnFamiliesAsync(path[, options])` | Promise<Array<string>> | list on a pool thread |

## Keys and values

A key is a string or an `ArrayBuffer`. Binary keys come back as `ArrayBuffer` from `entries` and `iterator.key`; valid UTF-8 keys come back as strings.

A value is a string, an `ArrayBuffer`, a JSON value (object, array, number, boolean or `null`), a BigInt, or `undefined`/`null` (stored as null). Values keep their type: a buffer comes back as an `ArrayBuffer`, JSON comes back as JSON, and numbers keep integer/float shape.

Values written by this plugin carry a small type marker. Values written by the leveldb plugin keep their types too, and a database written by another RocksDB tool can still be read: untagged values come back as strings when they are valid UTF-8, otherwise as `ArrayBuffer`s.

## Merge

Open with `{mergeOperator: "add"}` or `{mergeOperator: "append"}` and use `merge()` (or `{type: "merge"}` in a batch) to update a value without reading it first. Many writers can merge the same key concurrently without losing an update.

| Operator | Values | Result |
|---|---|---|
| `"add"` | numbers | the sum; integers stay integers until they overflow 64 bits, then the sum is a double |
| `"append"` | strings, ArrayBuffers | joined with `mergeSeparator` (default `""`); an ArrayBuffer on either side makes the result one |

A missing key takes the operand as it is. A `merge()` with a value of the wrong type, or without a merge operator, throws and writes nothing; a batch with one writes nothing either. When the stored value has the wrong type, reading that key fails with a corruption error until a `put()` replaces it; other keys are not affected. A column family created later inherits the operator unless its own options name another.

## Folder limits

For a script with folder limits databases and checkpoints go in `data`, and relative names start there. A database cannot be in `shared`: rocksdb writes into its folder even when it only reads. `listColumnFamilies()` can read one there. One database has one opener, so give each user a long-lived script that owns it.

## Options

`new rocksdb(path, options)`, `open()`, `createColumnFamily()`, `destroy()`, `repair()` and `listColumnFamilies()` accept the same object; unknown names are ignored:

| Option | Default | Behavior |
|---|---|---|
| `createIfMissing` | `true` | create the database when the directory has none |
| `createMissingColumnFamilies` | `true` | create the `columnFamilies` that do not exist yet |
| `columnFamilies` | `[]` | families to open besides the existing ones |
| `readOnly` | `false` | open for reading only; writes, flushes and compactions fail |
| `errorIfExists` | `false` | fail when the database already exists |
| `paranoidChecks` | `true` | aggressive internal checking |
| `writeBufferSize` | `67108864` | memtable size before a flush |
| `maxOpenFiles` | `-1` | open file budget; -1 keeps every file open |
| `maxFileSize` | `67108864` | target bytes per table file (`target_file_size_base`) |
| `maxBackgroundJobs` | `2` | concurrent flushes and compactions |
| `parallelism` | `0` | threads for the background pools (`IncreaseParallelism`); 0 keeps the defaults |
| `blockSize` | `4096` | uncompressed block size; values above 2³² − 1 bytes are rejected |
| `blockRestartInterval` | `16` | keys between restart points |
| `compression` | `"snappy"` | `"snappy"`, `"none"`, or a boolean |
| `cacheSize` | `0` | LRU block cache bytes; 0 uses RocksDB's default cache |
| `bloomBits` | `0` | Bloom filter bits per key; 0 disables the filter |
| `mergeOperator` | none | `"add"` or `"append"` |
| `mergeSeparator` | `""` | separator for `"append"` |

`put`, `del`, `merge`, `batch` and `deleteRange` take `{sync: boolean, disableWAL: boolean, columnFamily}`. `get`, `multiGet`, `has`, `entries` and `new iterator()` take `{verifyChecksums: boolean, fillCache: boolean, columnFamily}`; `entries` additionally takes `{reverse, limit}`. Options of the wrong type throw.

## snapshot

`new snapshot(db)` captures the current state. Reads through the snapshot keep seeing it until `release()` (or the finalizer) runs. The snapshot holds the database alive, so it is safe to close the `rocksdb` wrapper first.

| Member | Returns | Behavior |
|---|---|---|
| `isValid` | boolean | false after `release()` |
| `sequence` | number | the sequence number the snapshot was taken at; 0 after `release()` |
| `get(key[, options])` | any \| undefined | read as of the snapshot |
| `getAsync(key[, options])` | Promise<any \| undefined> | snapshot read on a pool thread |
| `multiGet(keys[, options])` | Array<any \| undefined> | many keys as of the snapshot |
| `multiGetAsync(keys[, options])` | Promise<Array> | snapshot multiGet on a pool thread |
| `entries([start[, end[, options]]])` | Array<{key, value}> | ordered range as of the snapshot |
| `entriesAsync([start[, end[, options]]])` | Promise<Array<{key, value}>> | snapshot range on a pool thread |
| `release()` | boolean | release the RocksDB snapshot |

## iterator

`new iterator(db[, readOptions])` creates a forward/backward iterator over one column family. It reads a fixed view of the data; `refresh()` moves it to the latest state. It is not thread safe, like RocksDB's own iterator. `key` and `value` read as `undefined` when the iterator is not valid.

| Member | Returns | Behavior |
|---|---|---|
| `valid` | boolean | true when the iterator points at a key |
| `key` | any \| undefined | current key |
| `value` | any \| undefined | current value |
| `status` | string | RocksDB status text (empty when ok) |
| `seek(key)` | boolean | first key at or after `key` |
| `seekForPrev(key)` | boolean | last key at or before `key` |
| `seekToFirst()` | boolean | first key |
| `seekToLast()` | boolean | last key |
| `next()` | boolean | advance; false when not valid |
| `prev()` | boolean | go back; false when not valid |
| `refresh()` | boolean | see the writes made since the iterator was created |
| `close()` | boolean | release the iterator |

## Async

Every call that touches the database has two forms, and both run the RocksDB work on one of voda's pool threads for blocking work, so the script's own thread never blocks. The plain form suspends only the calling script until the result is there and returns it, or throws its error; the other scripts of its thread keep running. The `…Async` form returns a Promise of the same result, rejected with the error. Both are the same native call. A stop of the script while it waits ends the wait at once; the RocksDB call that has started runs to its end, and the database stays open until it has. `new rocksdb(path)` opens the database on the calling thread, because a constructor cannot wait; use `open()` to open it off the thread. The iterator's `seek`, `next` and `prev` move a cursor and run on the calling thread. Each call holds the database (and its column family) until it settles, so `close()` or `dropColumnFamily()` while calls are in flight is safe.

The writes of one database object (`put`, `del`, `merge`, `batch`, `deleteRange`, the column family calls, `flush`, `createCheckpoint`, `open`, `close`) run in the order in which you make them, also when you do not await each one. Reads run at the same time as other calls: await a write before you read its value. Neighbouring `put`, `del` and `batch` calls with the same options that wait for their turn go to the disk together, so many calls with `{sync: true}` at once share one flush.

## Examples

| Script | Shows |
|---|---|
| [main.voda](rocksdb/main.voda) | open, put/get/multiGet/delete, close and destroy |
| [async.voda](rocksdb/async.voda) | the `…Async` forms, a concurrent flood and a rejection |
| [iterators.voda](rocksdb/iterators.voda) | `entries` ranges, the `iterator` class, `seekForPrev`, `refresh` and `deleteRange` |
| [snapshots.voda](rocksdb/snapshots.voda) | stable reads while writes continue, sequence numbers |
| [batch.voda](rocksdb/batch.voda) | atomic puts, deletes, merges and range deletes |
| [column_families.voda](rocksdb/column_families.voda) | families on open, per-family reads and writes, create and drop |
| [merge.voda](rocksdb/merge.voda) | `"add"` counters and `"append"` logs |
| [checkpoint.voda](rocksdb/checkpoint.voda) | an openable copy of a live database |
| [options.voda](rocksdb/options.voda) | open options, read-only handles, properties, sizes, flush and compaction |


# API: benchmark

plugin — import `benchmark` from `"bench.plugin"`

Google Benchmark exposed to scripts. Register JavaScript cases, then run them; Google Benchmark prints its usual table. Every script has its own case registry — cases never leak between scripts or threads.

## benchmark

The module exports a single `benchmark` object per script. It is not a class: call its methods directly. The cases registered on it belong to this script only and are freed with its context.

| Call | Behavior |
|---|---|
| `benchmark.add(name, fn[, params])` | registers a case on this script's benchmark object. Every iteration calls `fn(params)`; `params` is passed as one argument and defaults to `undefined`. Returns `true` when the case was registered, `false` for an empty or already used name. |
| `benchmark.run([options])` | runs the cases registered on this object and prints Google Benchmark's report. `options.minTime` is Google Benchmark's `--benchmark_min_time` (`"0.01s"`, `"1x"`); without it the library's default applies. Cases from other scripts are never included. It can be called again; the cases stay registered. Runs from different scripts are serialized because Google Benchmark has process-wide state. |
| `benchmark.count` | the number of cases registered on this object. |
| `benchmark.sleep(ms)` | A pool thread for blocking work sleeps `ms`; returns the milliseconds it really took. Only the calling script waits: the other scripts of its thread keep running. |
| `benchmark.sleepAsync(ms)` | The same, as a Promise: the script keeps running meanwhile. |

Cases run on the script's own thread, one at a time. The time spent inside the callback is what gets measured; the callback must return a number (the plugin converts it to a 32-bit integer, and a non-numeric return raises `Not a number!`). If a case throws, the remaining cases are skipped and the exception is rethrown to the script.

## Examples

| Script | Shows |
|---|---|
| [benchmark.voda](benchmark/benchmark.voda) | registering cases with and without parameters, then running them |


# API: cpp_demo

C++ — `core_js.hpp` and the installed runtime

A minimal plugin built outside the voda source tree. It uses only the installed `include/` headers and runtime library (`lib/voda.lib` on Windows), with a small CMake project.

## What it shows

The class factory returns a `voda::unique_ptr` for the payload, made with `voda::make_unique`. The binding transfers ownership to the JS instance at construction and destroys the payload when the instance is collected.

- a payload class derived from `js_base`, with a static `create()`
- plain functions such as `add` and a read/write property (`counter`)
- a JavaScript callback (`js_function`) with a `value` argument and result, plus `str_view` and `typed_array_view<uint8_t>` on the script thread
- calls that wait: a function returning `voda::promise<T>`, bound with `VODA_JS_WAITING(name, fn)` under two names — `name()` suspends only the calling script and returns the value (throws the error), `nameAsync()` returns a Promise; both are the one native call
- the two ways to make the promise: `voda::blocking(fn)` runs a blocking call on one of voda's pool threads (what it throws fails the call), `voda::make_promise<T>()` gives a resolver a callback API settles from any thread — the plugin starts no threads of its own
- calls that must keep their order: `voda::blocking()` jobs may run at the same time and in any order; the calls of one `voda::call_queue`, `queue.run(fn)`, run one after the other in the order they were made, and take one pool thread however many wait
- free and member functions, `void` results, a promise settled before it is returned, and the ways a call fails: the job throws, the function throws before the promise exists, the resolver is dropped unsettled
- a plugin-defined result, `boxed_int32`, converted on the script thread by the plugin's own `arg_t<boxed_int32>::set`
- every `arg_t<T>` a promise can carry, each in three shapes (`blocking_X`, `ready_X`, `reject_X`), each in both forms — see the table below
- the plugin ABI: `voda_plugin_create` / `voda_plugin_free`, both `noexcept` and implemented with `create_plugin<T>()` / `free_plugin()` from `core_js.hpp` — no C++ exception may leave a plugin; a constructor that throws makes the `import` fail with `InternalError: plugin initialization failed: …`
- a Web IDL class, `greeting`: `create(js_args const&)` with `required_arguments`, `web_property` / `web_function` entries, a static function from `get_static_entries()` and `to_string_tag` — argument conversions that throw pass their exception through, missing arguments and a foreign `this` throw `TypeError` (see the core_js Web IDL bindings)
- a voda object the plugin hands out (`<voda/objects.hpp>`): `note`, an `ibuffer`, made with `make_object<T>(…)` from `core_js.hpp`. Its code lives in the plugin and it can outlive every script that imported the plugin (sent to a task, kept by another plugin), so it keeps the plugin's library loaded until it is released — an object made with `std::make_shared` would not, and a Debug build refuses it when it enters JS. Objects that never leave the plugin need nothing of this. An unused library is unloaded by the pool watchdog once nothing has held it for two ticks (5–10 s), and every library when the process ends The same header has the interfaces scripts hand to plugins — `ibuffer`, `ivideo_sample`, `iaudio_sample`, `icertificate` (a `voda:crypto` certificate: leaf, chain and PKCS#8 key as DER) … — read with `query_cast<T>()` from an `std::shared_ptr<iobject>` argument. A `Blob` is an `iblob`, a `File` an `ifile`: `read_blob` reads its parts in place, and `report` hands out one of the plugin
- a `.plugin` shared library named after the module (`cpp_demo.plugin`)

## Integer and storage helpers

`<voda/utils.hpp>` provides `try_narrow<T>(n)` for a checked integer conversion and `integer_cast<T>(n)` for a conversion whose range the caller knows, or where wrapping is intentional. The checked form returns an empty optional if the value cannot be represented. See `bytes(n)` in `plugin.cpp` for both forms. `parse_integer<T>(text)` reads a whole decimal string and returns an empty optional for invalid or out-of-range input.

`is_aligned_for<T>(p)` checks a non-null address. `as_aligned<T>(p)` preserves constness and requires a live, aligned `T`. `as_elements<T>(bytes)` requires aligned, writable storage containing whole elements; on standard libraries without `start_lifetime_as_array` those elements must already be live. An owning `typed_array<T>` can copy unaligned external JS storage; `typed_array_view<T>` rejects it.

`load_little_endian<T>(bytes)` reads an unsigned integer from a byte view that holds at least `sizeof(T)` bytes. `append_little_endian(out, n)` appends the same bytes to a string. Neither operation requires an aligned byte address. `is_valid_utf8(text)` checks strict UTF-8 (no overlongs, surrogates or code points above U+10FFFF). `utf8_tail_length(bytes)` returns how many trailing bytes form an incomplete UTF-8 sequence (0–3), for splitting a stream at a read boundary.

## Every type, every shape

Templates `blocking_of<T>`, `ready_of<T>` and `reject_of<T>` give each type below three waiting calls of one argument `v`, each under two names (`blocking_X` and `blocking_XAsync` …): the value goes JS → C++ (`arg_t<T>::get`), to a pool thread or straight into a resolver, and back (`arg_t<T>::set`). `blocking_X` and `ready_X` give `v` back; `reject_X` fails with `"rejected"`.

| X | T |
|---|---|
| `bool`, `int8`, `uint8`, `int16`, `uint16`, `int32`, `uint32`, `int64`, `float`, `double` | the C++ scalar of that name |
| `string`, `std_string` | `voda::string`, `std::string` |
| `buffer`, `jsbuf` | `voda::buffer` (ArrayBuffer), `jsbuf` (any value, serialized) |
| `json`, `var`, `error`, `options` | `voda::json`, `var`, `std::error_code` (an Error), `options` |
| `int8_array` … `float64_array` | `typed_array<T>` for every element type: int8, uint8, `uint8_clamped`, int16, uint16, int32, uint32, int64, uint64, `float16_bits`, float, double |
| `span` | `std::span<int32_t const>` — return-only, no argument: views a static array |
| `void` | no argument, resolves with `undefined` |

Types that hold JS values — `value`, `js_function`, `str_view`, `typed_array_view<T>` — belong to the script's thread and cannot be carried by a promise. The in-tree build (`src/plugins/cpp_demo`) runs this matrix in the test run (`tests/cpp_demo/cpp_demo.test.voda`) and under load (`tests/stress/futures.test.voda`).

Native code consuming `media.plugin` images can bind a `voda::video_sample_ptr` for `image.sample()` or a `std::shared_ptr<voda::ipacket>` for `image.encode()`. The read-only packet's `codec_id()` returns `voda::codec::mjpeg`, `png`, `webp` or `bmp`; `data()` and `size()` describe the complete file bytes while the packet is held.

A codec made by another plugin (FFmpeg.plugin's `video_encoder` …) is bound the same way: `voda::video_encoder_ptr`, `video_decoder_ptr`, `audio_encoder_ptr`, `audio_decoder_ptr`, `video_converter_ptr`, `audio_resampler_ptr`. Set its output handler once, before the first input, then feed it:

```cpp
void consume(voda::video_encoder_ptr const& enc, voda::video_sample_ptr const& frame)
{
    enc->set_handler([](voda::packet_ptr packet) {   //  0..n per frame, maybe from another thread
        send(packet);
    });
    if (auto const ec = enc->encode(frame, voda::encode_flags::keyframe); ec) [[unlikely]] {
        LOGE("encode: {0}", ec.message());
    }
}
```

## Build

Point `VODA_ROOT` at the install prefix — the folder that has `include/` and `lib/` side by side.

```
cmake -S docs/cpp_demo -B docs/cpp_demo/build \
      -DVODA_ROOT=<prefix>
cmake --build docs/cpp_demo/build
```

Waiting bindings use the installed SDK headers and link to `libvoda`. They do not require Boost or liburing headers or build flags. Rebuild plugins against the matching SDK. Match the SDK's C++ standard library and build settings. For a Linux Debug SDK built against libstdc++, configure the demo with `-DCMAKE_CXX_FLAGS="-D_DEBUG -D_GLIBCXX_DEBUG=1"`.

### Windows

Use the Visual Studio developer prompt for the SDK's target, with Clang and Ninja on `PATH`. Use `clang-cl`, the MSVC standard library, and the same Debug or Release configuration as `voda.dll`. For example, with the amd64 Release SDK:

```
cmake -G Ninja -S "<prefix>\docs\cpp_demo" -B cpp_demo-build ^
      -DCMAKE_CXX_COMPILER=clang-cl -DCMAKE_CXX_COMPILER_TARGET=x86_64-pc-windows-msvc ^
      -DCMAKE_BUILD_TYPE=Release -DVODA_ROOT="<prefix>"
cmake --build cpp_demo-build
```

For ARM64, select the ARM64 developer environment and SDK prefix and use `aarch64-pc-windows-msvc` as the compiler target.

### Android

Point `VODA_ROOT` at the install for the target ABI. Use the same NDK and API level as Voda, for example:

```
cmake -G Ninja -S docs/cpp_demo -B cpp_demo-android \
      -DVODA_ROOT=<prefix> -DCMAKE_BUILD_TYPE=Release \
      -DCMAKE_TOOLCHAIN_FILE="$ANDROID_NDK/build/cmake/android.toolchain.cmake" \
      -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-33 -DANDROID_STL=c++_shared
cmake --build cpp_demo-android
```

## Run

The plugin loader looks in the script folder, the library folder, the executable folder and the current folder. Run from the build folder, where `cpp_demo.plugin` is:

```
cd docs/cpp_demo/build
<prefix>/bin/voda ../cpp_demo.voda
```

On Windows, run the installed `voda.exe` from the demo build folder:

```
cd cpp_demo-build
"<prefix>\bin\voda.exe" "<prefix>\docs\cpp_demo\cpp_demo.voda"
```

Expected output (the two debug lines from the runtime are omitted):

```
_info_: {"hash":...,"name":"cpp_demo","description":"minimal C++ plugin","version":1}
add(2, 3): 5
counter: 1
counter after set: 10
add(10, 20): 30
counter after add: 11
fail: InternalError: fail: boom
failAsync: InternalError: failAsync: boom
fail_nowAsync: InternalError: fail_nowAsync(string): early
forgetAsync: InternalError: forgetAsync: ended without a result
inspect: InternalError: inspect(object): DataCloneError: a function cannot be sent
async: ok
```

## Host program

`cpp_demo_host` embeds voda through the C API instead of extending it. It runs two signed apps, each on a thread of its own: `ping` asks the host three times with `parent.sendAsync(n)`, the host forwards each question to `pong` with `voda_send()` and answers `ping` with `voda_reply_send()`. When `ping` finishes, the host calls `voda_close()` on `pong`, which ends it. See the C API reference.

```
cd docs/cpp_demo
voda pack ping          # ping.vapp, signed with your key
voda pack pong
build/cpp_demo_host
```

Expected output:

```
ping: 1 -> 2
ping: 2 -> 4
ping: 3 -> 6
ping: 12
```

## Files

| File | Purpose |
|---|---|
| `CMakeLists.txt` | finds the SDK headers and library, builds a `MODULE` library with the `.plugin` suffix |
| `plugin.cpp` | the payload class, its JS entries, and the plugin ABI |
| `host.cpp` | `cpp_demo_host`: a program that runs two apps through the C API (`voda_js.h`), each on its own thread, and passes the questions of one to the other |
| `ping/`, `pong/` | the folders of the two apps |
| [cpp_demo.voda](cpp_demo/cpp_demo.voda) | imports `cpp_demo.plugin` and exercises properties, callbacks, views, both waiting forms, failure handling and Web IDL |

## API

| Export | Type | Description |
|---|---|---|
| `new cpp_demo()` | constructor | creates the payload through `cpp_demo::create()` |
| `add(a, b)` | function | returns `a + b` and increments `counter` |
| `counter` | property | number of `add` calls; writable |
| `call(callback, value)` | function | calls the JavaScript function with `value` on this script's thread and returns its result, including the same object if returned. A non-function or a throwing callback surfaces as an `InternalError` |
| `matches_utf8(text, bytes)` | function | compares a string's UTF-8 bytes to a `Uint8Array` view, respecting its offset and length. `null` and `undefined` read as empty; an incompatible type throws `InternalError` |
| `_info_` | property | the class identity and its entries, as JSON |
| `slow_add(a, b)` | waits | static, `voda::blocking()`: `a + b` from a pool thread |
| `counter_later()` | waits | const member: a copy of `counter` taken at the call — the job never touches `this` |
| `append_digit(d)` | waits | member, `voda::call_queue`: appends a digit to a number and returns it; the calls run in the order they were made |
| `sleep(ms)` | waits | `voda::promise<void>`: `undefined` after `ms` |
| `file_size(name)` | waits | the size of a file; the parameter `file_name<file_access::read>` checks the name against the folder limits of the calling script |
| `hello(name)` | waits | `voda::make_promise()`, resolved before it is returned: `"hello, " + name` |
| `describe(n)` | waits | `voda::promise<voda::json>`: `{n, even, square}` |
| `bytes(n)` | waits | `voda::promise<voda::buffer>`: an ArrayBuffer of `0..n-1` modulo 256; a negative length is an error |
| `delay(ms, value)` | waits | `value` after `ms` |
| `fail(what)` | waits | the job throws: `fail()` throws `InternalError`, `failAsync()` rejects with it |
| `fail_now(what)` | waits | throws before the promise exists: the same as a throw in the job — `fail_nowAsync()` rejects, never throws at the call |
| `forget()` | waits | drops its resolver unsettled: fails with `ended without a result` |
| `inspect(v)` | function | takes a `voda::payload` (`<voda/payload.hpp>`, the form of task args and messages) and reads it in C++: returns `{entries, objects, bytes, port}`. A value that cannot be sent (a function) throws `InternalError: … DataCloneError: …` |
| `note(text)` | function | a read-only `buffer` object (`name` `"cpp_demo.note"`) holding the UTF-8 bytes of `text`, made with `make_object`; it goes by reference in task args and messages |
| `echo(v)` | waits | `voda::promise<voda::payload>`: the same structured value back from a pool thread — cycles, `Map`, `Date`, typed arrays intact |
| `new greeting(name)` | constructor | Web IDL class; `greeting.length === 1`; a missing or empty name throws `TypeError`; subclassable |
| `greeting.anonymous()` | static function | a greeting named `"anonymous"` |
| `greeting.name` | property | read/write; the new value is converted to a string |
| `greeting.greet(whom)` | function | `"hello " + whom + " from " + name`; requires one argument |

Every *waits* entry is two functions: `name(…)` returns the value and `nameAsync(…)` a Promise of it.

