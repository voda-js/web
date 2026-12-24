#!/usr/bin/env voda
//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  one instance of connections.voda: its connection was made on this
//  thread and stays here. It reads one request line, asks the server for
//  its settings - plain data, as a message - and answers.
//
export default async function (conn) {
    const [verb, path] = (await conn.readLineAsync()).split(" ");
    const settings = await parent.sendAsync({verb, path, at: new Date()});

    if ("GET" === verb || settings.get("writable").includes(path)) {
        await conn.writeAsync(`${settings.get("greeting")} ${verb} ${path}\n`);
    } else {
        await conn.writeAsync(`busy: ${path} is read only\n`);
    }
    conn.end();
    await conn.closeAsync();
}
