//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
import {certificate} from "voda:crypto";

//  args: the --json args of the example's default function. Without files a
//  one-day certificate for the loopback addresses is made here.
export function tlsOptions(args) {
    const {certFile, keyFile, caFile} = args ?? {};
    if (certFile) {
        const cert = certificate.load(certFile, keyFile ? {keyFile} : undefined);
        const ca = certificate.loadAll(caFile ?? certFile);
        return {server: {cert}, client: {ca}};
    }
    const cert = certificate.create({
        subject: {CN: "voda-loopback"},
        altNames: ["127.0.0.1", "::1"],
        days: 1,
    });
    return {server: {cert}, client: {ca: cert}};
}
