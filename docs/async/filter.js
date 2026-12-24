#!/usr/bin/env voda
//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  the worker of transfer.voda: inverts each frame it is given and
//  transfers it back - it keeps no copy
//
export default function () {
    const report = {count: 0};

    //  listens until the parent closes its side
    parent.onmessage = ({frame, n}) => {
        const px = new Uint8Array(frame);
        for (let i = 0; i < px.length; ++i) {
            px[i] = 255 - px[i];
        }
        parent.post({frame, n}, {transfer: [frame]});
        ++report.count;
    };
    return report;
}
