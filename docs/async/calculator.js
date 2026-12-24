#!/usr/bin/env voda
//
//  (c) 2025 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  one instance of messages.voda: a calculator. While parent.onmessage is
//  set it keeps listening, until the parent closes its side. Its result is
//  sent once it has ended, so the counts are the final ones.
//
export default function ({digits}) {
    const report = {answered: 0, refused: 0};

    //  tell the parent - no reply, nothing waits
    parent.post({log: `ready, ${digits} digits`});

    parent.onmessage = (msg) => {
        switch (msg.op) {
            case "add":
                ++report.answered;
                return msg.a + msg.b;

            case "div":
                if (0 === msg.b) {
                    ++report.refused;
                    //  rejects the parent's send with this error
                    throw new Error("division by zero");
                }
                ++report.answered;
                return Number((msg.a / msg.b).toFixed(digits));

            case "ask back":
                //  the reply is the parent's answer - a promise is awaited
                return parent.sendAsync({log: "asking back"});
        }
    };
    return report;
}
