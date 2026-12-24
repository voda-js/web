//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  three requests to each port over one kept-alive connection, with bare calls
//
import {client} from "voda:net:http";

export default function ({host, ports}) {
    const answers = [];

    for (const port of ports) {
        const conn = new client({timeout: 5000}).connect(host, port);
        for (const path of ["/one", "/two", "/three"]) {
            answers.push(`${port}${path} -> ${conn.request({path}).text}`);
        }
        conn.close();
    }
    return answers;
}
