//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  One connection of the server in coro_runs.voda: starts a run for each request.
//
import {coro} from "voda:async";

export default async function (connection)
{
    using handler = new coro("coro_runs_handler.js");
    //  this function is not a run: it needs the Async forms
    for (let stream; null !== (stream = await connection.acceptAsync());) {
        const current = stream;
        handler.runAsync(current).catch(e => current.respondAsync(500, {error: e.message}));
    }
}
