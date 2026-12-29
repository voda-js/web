//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  Answers one request of coro_runs.voda, on a stack of its own. No await: each
//  waiting call pauses only this run.
//
import {sleep} from "voda:utils";

export default function (stream)
{
    const {path} = stream.readMessage();
    if ("/slow" === path) sleep(300);
    if ("/broken" === path) throw new Error("no such page");
    stream.respond(200, {path});
}
