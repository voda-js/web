//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  One task instance of source.voda: listen to the named source and tell
//  the parent what arrived.
//
import {sink} from "voda:async";

export default function ({id})
{
    const input = new sink("demo");

    input.onmessage = (message) =>
    {
        console.log(`${id}: ${message.text}`);
        parent.post({kind: "got", id, n: message.n});
    };
    input.start();

    parent.onmessage = (message) =>
    {
        if ("stop" === message.op)
        {
            input.stop();
            parent.onmessage = null;
            return "stopped";
        }
        return null;
    };

    parent.post({kind: "ready", id});
    return "listening";
}
