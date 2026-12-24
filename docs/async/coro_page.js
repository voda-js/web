//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  the dynamic page of coro.voda: loaded once, called for every request. It
//  works with the connection of the server itself, which a task cannot get.
//
let visits = 0;

//  the server's message: settings, before the first request
let title = "voda";
parent.onmessage = msg => { title = msg.title; };

export default async function (conn, request) {
    ++visits;
    parent.post(`${request.path}, visit ${visits}`);
    if ("/broken" === request.path) throw new Error("no such page");
    await conn.respondAsync(200, {title, path: request.path, visits});
}
