#!/usr/bin/env voda
//
//  (c) 2025 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  one task instance, started by task.voda. Its module runs once per
//  instance; the default function gets the start() argument and its
//  result is the instance's result.
//
export default function ({n}) {
    if (n < 0) {
        throw new RangeError(`n must not be negative, not ${n}`);
    }

    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        sum += i;
    }

    //  a message to the task's onmessage - see messages.voda
    parent.post({n, sum});
    return sum;
}
