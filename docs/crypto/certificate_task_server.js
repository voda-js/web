//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  the task of certificate_tasks.voda: a TLS server with the certificate it
//  was given, for one connection
//
import {certificate} from "voda:crypto";
import {server} from "voda:net:tls";

export default async function ({cert}) {
    const listener = new server({cert, timeout: 5000});
    parent.post(listener.listen(0, "127.0.0.1"));
    const peer = await listener.acceptAsync();
    await peer.writeAsync(`${await peer.readLineAsync()} from a task (${cert instanceof certificate})\n`);
    await peer.closeAsync();
    listener.close();
    return certificate.create({subject: {CN: "made in a task"}});
}
