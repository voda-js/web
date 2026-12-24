//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  one connection from server.start(), on a pool thread: bare calls wait
//  in place, the connection closes when this ends
//
export default function (peer) {
    for (let request; (request = peer.read()) !== null; ) {
        peer.respond(200, {pool: request.path});
    }
}
