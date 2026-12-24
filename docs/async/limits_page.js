//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  the page of limits.voda: notes of one user. Relative names start in the data
//  folder of the user it runs for.
//
import {exists, file} from "voda:fs";

//  a whole file, as text
function read(name)
{
    const input = new file(name, "rb");
    try {
        return new TextDecoder().decode(input.read());
    } finally {
        input.close();
    }
}

export default async function (conn, path, query)
{
    try {
        if ("/add" === path) {
            const notes = new file("notes.txt", "ab");
            notes.write(`${query.get("text")}\n`);
            notes.close();
            await conn.respondAsync(200, "added");
        } else if ("/read" === path) {
            await conn.respondAsync(200, read(query.get("name")));     //  a name from the visitor
        } else if ("/plugin" === path) {
            await import("sqlite.plugin");
            await conn.respondAsync(200, "loaded");
        } else {
            const greeting = read(`${script.options.shared}/greeting.txt`);
            const notes = exists("notes.txt") ? read("notes.txt") : "";     //  none before the first /add
            await conn.respondAsync(200, `${greeting}\n${notes}`);
        }
    } catch (e) {
        await conn.respondAsync(400, "refused");
    }
}
