//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  cpp_demo host - a program that runs two scripts and passes messages between them
//
//  "ping" asks the host three times for a number; the host forwards each question to "pong" and
//  hands its answer back. Each script runs on a thread of its own; all callbacks run on the
//  thread of the script that triggers them. Ping's console output comes to the host as events
//  (voda_options.console_events), which prints it with a prefix. Exit code 0 when ping gets
//  2 + 4 + 6 = 12.
//
#include <voda_js.h>
#include <cstdio>
#include <string>
#include <thread>

namespace
{
    /// The two scripts and what ping ended with.
    struct demo
    {
        voda_script* ping = nullptr;    ///< asks
        voda_script* pong = nullptr;    ///< answers
        std::string result;             ///< ping's FINISH value
    };

    /// Ping's sources: sendAsync() waits for the host's answer.
    constexpr char const ping_source[] = R"(
        export default async function () {
            let sum = 0;
            for (let n = 1; n <= 3; ++n) {
                const answer = await parent.sendAsync(n);
                console.log(`ping: ${n} -> ${answer}`);
                sum += answer;
            }
            return sum;
        }
    )";

    /// Pong's source: it answers every message until the host closes.
    constexpr char const pong_source[] = "parent.onmessage = (n) => n * 2;";

    /// Hands pong's answer to ping's waiting sendAsync().
    void forward_answer(voda_value const* answer, void* param)
    {
        auto* const reply = static_cast<voda_reply*>(param);
        if (VODA_TYPE_ERROR == answer->type) {
            voda_reply_fail(reply, std::string{answer->str.ptr, answer->str.len}.c_str());
        } else {
            voda_reply_send(reply, answer);
        }
    }

    /// Ping's messages: forwarded to pong, the answer goes back to ping.
    void on_ping_message(voda_value const* msg, voda_reply* reply, void* param)
    {
        auto const& d = *static_cast<demo const*>(param);
        if (nullptr == reply) {
            return;
        }
        if (!voda_send(d.pong, msg, &forward_answer, reply)) {
            voda_reply_fail(reply, "pong has ended");
        }
    }

    /// Ping's events: its console output, its result, and the end of the conversation.
    void on_ping_event(voda_event event, voda_value const* value, void* param)
    {
        auto& d = *static_cast<demo*>(param);
        if (VODA_EVENT_STDOUT == event || VODA_EVENT_STDERR == event) {
            std::fprintf(VODA_EVENT_STDOUT == event ? stdout : stderr, "[ping console] %.*s\n",
                static_cast<int>(value->str.len), value->str.ptr);
            return;
        }
        if (VODA_EVENT_FINISH != event) {
            return;
        }
        d.result = VODA_TYPE_I32 == value->type ? std::to_string(value->i32)
            : std::string{value->str.ptr, value->str.len};
        voda_close(d.pong);     //  nobody asks any more: pong may end
    }
}

int main()
{
    auto d = demo{};

    auto ping_opts = voda_options{};
    ping_opts.name = "ping";
    ping_opts.level = VODA_LOG_LEVEL_WARN;
    ping_opts.event = &on_ping_event;
    ping_opts.console_events = true;
    ping_opts.message = &on_ping_message;
    ping_opts.param = &d;

    auto pong_opts = voda_options{};
    pong_opts.name = "pong";
    pong_opts.level = VODA_LOG_LEVEL_WARN;

    d.ping = voda_create(ping_source, &ping_opts);
    d.pong = voda_create(pong_source, &pong_opts);
    if (nullptr == d.ping || nullptr == d.pong) {
        std::fputs("cannot create the scripts\n", stderr);
        return 1;
    }

    //  one thread per script; the pool of their tasks is shared
    auto ok = true;
    {
        auto const pong = std::jthread{[&d]() {voda_run(d.pong);}};
        ok = voda_run(d.ping);
    }

    voda_release(d.ping);
    voda_release(d.pong);
    std::printf("ping: %s\n", d.result.c_str());
    return ok && "12" == d.result ? 0 : 1;
}
