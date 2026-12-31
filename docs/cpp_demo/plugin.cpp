//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
//  cpp_demo - a minimal voda plugin, built against the installed SDK only
//
#include <core_js.hpp>
#include <algorithm>
#include <span>
#include <chrono>
#include <filesystem>
#include <stdexcept>
#include <thread>

namespace voda {
namespace js {
// A waiting binding can return a type that exists only in this plugin.
struct boxed_int32 final {
  int32_t value;
};

template <> struct arg_t<boxed_int32> final {
  /// Converts a boxed number to a JS number.
  /// @param ctx The JS context.
  /// @param box The boxed number.
  /// @return The JS number.
  static JSValue set(JSContext *ctx, boxed_int32 const &box) noexcept {
    return arg_t<int32_t>::set(ctx, box.value);
  }
};

//
//  an object the plugin hands out (<voda/objects.hpp>): read-only bytes.
//  Its code - vtable, destructor - is in this library, and it can outlive
//  every script that imported the plugin (sent to a task, kept by another
//  plugin), so it is made with make_object(): it keeps the library loaded
//  until it is released. std::make_shared would not.
//
class note final : public ibuffer {
  voda::string text_;

public:
  /// Creates a note with a text.
  /// @param text The text.
  explicit note(voda::string text) : text_{std::move(text)} {}

  /// @copydoc voda::iobject::name
  [[nodiscard]] constexpr std::string_view name() const noexcept override { return "cpp_demo.note"; }
  /// @copydoc voda::iobject::version
  [[nodiscard]] constexpr uint32_t version() const noexcept override { return 1; }
  /// @copydoc voda::iobject::iid
  [[nodiscard]] constexpr uint64_t iid() const noexcept override { return ibuffer::interface_id; }
  /// @copydoc voda::iobject::query
  [[nodiscard]] void *query(uint64_t id) const noexcept override { return query_interfaces<ibuffer>(this, id); }

  /// @copydoc voda::ibuffer::data
  [[nodiscard]] uint8_t const *data() const noexcept override {
    return reinterpret_cast<uint8_t const *>(text_.data());
  }
  /// @copydoc voda::ibuffer::size
  [[nodiscard]] size_t size() const noexcept override { return text_.size(); }
  /// @copydoc voda::ibuffer::mutable_data
  [[nodiscard]] uint8_t *mutable_data() noexcept override { return nullptr; }
  /// @copydoc voda::ibuffer::writable
  [[nodiscard]] bool writable() const noexcept override { return false; }
};

//
//  an ifile: a script gets it as a File, without a copy of large parts. Its
//  bytes are in two parts here; return an iblob for a Blob.
//
class report final : public ifile {
  voda::string text_;

public:
  /// Creates a report with a text.
  /// @param text The text.
  explicit report(voda::string text) : text_{std::move(text)} {}

  /// @copydoc voda::iobject::name
  [[nodiscard]] constexpr std::string_view name() const noexcept override { return "cpp_demo.report"; }
  /// @copydoc voda::iobject::version
  [[nodiscard]] constexpr uint32_t version() const noexcept override { return 1; }
  /// @copydoc voda::iobject::iid
  [[nodiscard]] constexpr uint64_t iid() const noexcept override { return ifile::interface_id; }
  /// @copydoc voda::iobject::query
  [[nodiscard]] void *query(uint64_t id) const noexcept override { return query_interfaces<ifile>(this, id); }

  /// @copydoc voda::iblob::size
  [[nodiscard]] uint64_t size() const noexcept override { return part(0).size() + part(1).size(); }
  /// @copydoc voda::iblob::type
  [[nodiscard]] std::string_view type() const noexcept override { return "text/plain"; }
  /// @copydoc voda::iblob::parts
  [[nodiscard]] size_t parts() const noexcept override { return 2; }
  /// @copydoc voda::iblob::part
  [[nodiscard]] std::span<uint8_t const> part(size_t no) const noexcept override {
    auto const text = 0 == no ? "report: "sv : 1 == no ? std::string_view{text_} : ""sv;
    return {reinterpret_cast<uint8_t const *>(text.data()), text.size()};
  }
  /// @copydoc voda::ifile::file_name
  [[nodiscard]] std::string_view file_name() const noexcept override { return "report.txt"; }
  /// @copydoc voda::ifile::last_modified
  [[nodiscard]] int64_t last_modified() const noexcept override { return 0; }
};

//
//  the payload class: a function, a property, and calls that wait. A bound
//  function that returns voda::promise<T> waits; VODA_JS_WAITING binds it
//  under two names: name() suspends only the calling script until the
//  result is there and returns it (throws its error), nameAsync() returns
//  a Promise. Both are the one native call.
//
//  Make the promise with voda::blocking(fn) for a blocking call - fn runs
//  on one of voda's pool threads, what it throws rejects - or with
//  voda::make_promise<T>() for a callback API: the callback settles the
//  resolver, from any thread. A plugin starts no threads of its own.
//
class cpp_demo final : public js_base<"cpp_demo", "minimal C++ plugin", 1> {
  int32_t counter_ = 0;
  std::shared_ptr<int64_t> number_ = std::make_shared<int64_t>(0); //  only the calls of digits_ touch it
  voda::call_queue digits_;

public:
  /// Creates a default-initialized object.
  cpp_demo() noexcept = default;
  /// Creates the plugin object. The binding calls it when the plugin is loaded.
  /// @return The plugin object.
  static voda::unique_ptr<cpp_demo> create() { return voda::make_unique<cpp_demo>(); }

  //  sync
  /// Adds two numbers and counts the call.
  /// @param a The first number.
  /// @param b The second number.
  /// @return The sum.
  int32_t add(int32_t a, int32_t b) noexcept {
    ++counter_;
    return a + b;
  }

  /// The counter.
  int32_t get_counter() const noexcept { return counter_; }
  /// Sets the counter.
  /// @param value The new counter.
  void set_counter(int32_t value) noexcept { counter_ = value; }

  /// Calls a JS function. Its arguments stay on the thread of the calling script.
  /// @param callback The function.
  /// @param argument Its argument.
  /// @return The result of the function.
  static value call(js_function const &callback, value const &argument) {
    return callback.call<value>(argument);
  }

  /// Compares a string with UTF-8 bytes.
  /// @param text The string.
  /// @param bytes The bytes.
  /// @return True if they are equal.
  static bool matches_utf8(str_view const &text, typed_array_view<uint8_t> const &bytes) noexcept {
    return std::ranges::equal(std::as_bytes(std::span{text.view()}), std::as_bytes(bytes.span()));
  }

  /// Adds two numbers on a pool thread. It is bound as slow_add(), which waits, and
  /// slow_addAsync(), which returns a promise.
  /// @param a The first number.
  /// @param b The second number.
  /// @return The sum.
  static voda::promise<int32_t> slow_add(int32_t a, int32_t b) {
    return voda::blocking([a, b] { return a + b; });
  }

  /// Returns a value with its own arg_t from a pool thread.
  /// @param n The number.
  /// @return The boxed number.
  static voda::promise<boxed_int32> boxed(int32_t n) {
    return voda::blocking([n] { return boxed_int32{n}; });
  }

  /// Reads the counter from a pool thread. The job gets a copy of the counter: it must not touch
  /// 'this', because the object can be gone when the job runs.
  /// @return The counter.
  voda::promise<int32_t> counter_later() const {
    return voda::blocking([counter = counter_] { return counter; });
  }

  /// Appends a digit to a number on a pool thread. Two voda::blocking() jobs may run at the same
  /// time and in any order; the calls of a voda::call_queue run one after the other, in the order
  /// they were made. Use one for an object whose calls change it.
  /// @param digit The digit.
  /// @return The number so far.
  voda::promise<int64_t> append_digit(int32_t digit) const {
    return digits_.run([number = number_, digit] { return *number = *number * 10 + digit; });
  }

  /// Waits on a pool thread. A voda::promise<void> resolves with undefined.
  /// @param ms The time in milliseconds.
  /// @return Resolves after the time.
  static voda::promise<void> sleep(int32_t ms) {
    return voda::blocking([ms] { std::this_thread::sleep_for(std::chrono::milliseconds{ms}); });
  }

  /// Settles a promise by hand, as for an API with callbacks. Here the "callback" comes at once.
  /// @param name The name to greet.
  /// @return The greeting.
  static voda::promise<voda::string> hello(voda::string const &name) {
    auto [p, r] = voda::make_promise<voda::string>();
    r.resolve(voda::string{"hello, "} + name);
    return std::move(p);
  }

  /// Reads the size of a file on a pool thread. A plugin that takes a file name must check it
  /// against the folder limits of the script (script.options.data and shared): file_name<> does it
  /// while the argument is read, and allowed_name() anywhere else on the script thread.
  /// @param name The checked name: use this one, not what the script passed.
  /// @return The size in bytes.
  static voda::promise<int64_t> file_size(file_name<file_access::read> const &name) {
    return voda::blocking([path = std::filesystem::path{std::u8string{name.begin(), name.end()}}] {
      return static_cast<int64_t>(std::filesystem::file_size(path));
    });
  }

  /// Returns a JSON object from a pool thread.
  /// @param n The number.
  /// @return An object with the number, whether it is even, and its square.
  static voda::promise<voda::json> describe(int32_t n) {
    return voda::blocking([n] { return voda::json{{"n", n}, {"even", 0 == n % 2}, {"square", n * n}}; });
  }

  /// Returns bytes from a pool thread. Fails for a negative length.
  /// @param n The number of bytes.
  /// @return The bytes.
  static voda::promise<voda::buffer> bytes(int32_t n) {
    return voda::blocking([n] {
      auto const count = voda::try_narrow<size_t>(n);
      if (!count) [[unlikely]] {
        throw_error("bytes(): length must be non-negative"sv);
      }
      auto buf = voda::buffer(*count);
      for (auto i = size_t{0}; i < *count; ++i) {
        buf[i] = voda::integer_cast<uint8_t>(i);
      }
      return buf;
    });
  }

  /// Returns a value after a time.
  /// @param ms The time in milliseconds.
  /// @param value The value.
  /// @return The value.
  static voda::promise<int32_t> delay(int32_t ms, int32_t value) {
    return voda::blocking([ms, value] {
      std::this_thread::sleep_for(std::chrono::milliseconds{ms});
      return value;
    });
  }

  /// Fails in the job: fail() throws in JS, failAsync() rejects.
  /// @param what The text of the error.
  /// @return Never a value.
  static voda::promise<int32_t> fail(voda::string what) {
    return voda::blocking([what = std::move(what)]() -> int32_t { throw std::runtime_error{std::string{what}}; });
  }

  /// Throws before the promise exists, which has the same result as a throw in the job.
  /// @param what The text of the error.
  /// @return Never a value.
  static voda::promise<int32_t> fail_now(voda::string const &what) {
    throw std::runtime_error{std::string{what}};
  }

  /// Drops a resolver without settling it, so the promise rejects ("ended without a result").
  /// @return Never a value.
  static voda::promise<int32_t> forget() {
    auto [p, r] = voda::make_promise<int32_t>();
    return std::move(p);
  }

  /// Reads a voda::payload (<voda/payload.hpp>) without JS, which works on any thread. A payload is
  /// a structured clone that belongs to no script; task arguments and messages are payloads. Voda
  /// objects in it are passed by reference.
  /// @param value The value.
  /// @return A payload with what was found.
  static voda::payload inspect(voda::payload const &value) {
    auto const root = value.root();
    auto bytes = int64_t{0};
    for (auto const &buf : value.buffers()) {
      bytes += static_cast<int64_t>(buf->size());
    }
    return voda::payload::record({
        {"entries", static_cast<int64_t>(root.size())},
        {"objects", static_cast<int64_t>(value.objects().size())},
        {"bytes", bytes},
        {"port", root["port"].integer().value_or(-1)},
    });
  }

  /// Makes a voda object of the plugin, see note above.
  /// @param text The text.
  /// @return The note.
  static buffer_ptr make_note(voda::string text) {
    return make_object<note>(std::move(text));
  }

  /// Makes a File, see report above.
  /// @param text The text.
  /// @return The report.
  static object_ptr make_report(voda::string text) {
    return make_object<report>(std::move(text));
  }

  /// Reads a Blob or a File of a script: its bytes stay where they are.
  /// @param obj The Blob.
  /// @return The type, the name (empty for a Blob) and the sum of all bytes.
  static voda::payload read_blob(object_ptr const &obj) {
    auto const blob = query_cast<iblob>(obj);
    if (nullptr == blob) [[unlikely]] {
      throw_error("read_blob: not a Blob"sv);
    }
    auto sum = int64_t{0};
    for (auto no = size_t{0}; blob->parts() > no; ++no) {
      for (auto const byte : blob->part(no)) {
        sum += byte;
      }
    }
    auto const file = query_cast<ifile>(obj);
    return voda::payload::record({
        {"type", voda::string{blob->type()}},
        {"name", nullptr == file ? voda::string{} : voda::string{file->file_name()}},
        {"sum", sum},
    });
  }

  /// Returns the same value from a pool thread.
  /// @param value The value.
  /// @return A promise for the value.
  static voda::promise<voda::payload> echo(voda::payload const &value) {
    return voda::blocking([value] { return value; });
  }

  //
  //  every arg_t<T> a promise can carry, in every shape - each T gets three
  //  waiting calls, X being its name in the table in get_entries():
  //
  //    blocking_X(v)  voda::blocking()              - v from a pool thread
  //    ready_X(v)     voda::make_promise(), settled before it is returned
  //    reject_X(v)    the job throws                - fails with "rejected"
  //
  //  T goes JS -> C++ (arg_t<T>::get), across a thread and back to JS
  //  (arg_t<T>::set). Types that hold JS values - value, js_function,
  //  str_view, typed_array_view<T> - belong to the script's thread and
  //  cannot be carried by a promise.
  //
  /// Returns a value from a pool thread.
  /// @tparam T The type of the value.
  /// @param v The value.
  /// @return A promise for the value.
  template <typename T> static voda::promise<T> blocking_of(T v) {
    return voda::blocking([v = std::move(v)]() mutable { return std::move(v); });
  }

  /// Returns a value with a promise that is settled before it is returned.
  /// @tparam T The type of the value.
  /// @param v The value.
  /// @return A promise for the value.
  template <typename T> static voda::promise<T> ready_of(T v) {
    auto [p, r] = voda::make_promise<T>();
    r.resolve(std::move(v));
    return std::move(p);
  }

  /// Fails in the job with "rejected".
  /// @tparam T The type of the value.
  /// @param v The value.
  /// @return A promise that rejects.
  template <typename T> static voda::promise<T> reject_of([[maybe_unused]] T v) {
    return voda::blocking([]() -> T { throw std::runtime_error{"rejected"}; });
  }

  //  std::span<T> is return-only (no arg_t<>::get): it views memory that
  //  must outlive the promise - here a static array
  static constexpr int32_t primes_[] = {2, 3, 5, 7, 11};
  using span_t = std::span<int32_t const>;
  /// Views a constant table of prime numbers.
  /// @return The prime numbers.
  static span_t primes() noexcept { return span_t{primes_}; }

  /// Returns a span from a pool thread.
  /// @return A promise for the prime numbers.
  static voda::promise<span_t> blocking_span() { return blocking_of(primes()); }
  /// Returns a span with a settled promise.
  /// @return A promise for the prime numbers.
  static voda::promise<span_t> ready_span() { return ready_of(primes()); }
  /// Fails in place of a span.
  /// @return A promise that rejects.
  static voda::promise<span_t> reject_span() { return reject_of(primes()); }

  //  void resolves with undefined
  /// Resolves with undefined from a pool thread.
  /// @return A promise without a value.
  static voda::promise<void> blocking_void() { return voda::blocking([] {}); }
  /// Resolves with undefined before it is returned.
  /// @return A promise without a value.
  static voda::promise<void> ready_void() {
    auto [p, r] = voda::make_promise<void>();
    r.resolve();
    return std::move(p);
  }
  /// Fails in place of no value.
  /// @return A promise that rejects.
  static voda::promise<void> reject_void() {
    return voda::blocking([] { throw std::runtime_error{"rejected"}; });
  }

  /// Describes the JS functions and properties of this type.
  /// @return The entry table and its length.
  static entries_t get_entries() noexcept {
    static constexpr js_list_entry entries[] = {
        function<"add", &cpp_demo::add>(),
        property<"counter", &cpp_demo::get_counter, &cpp_demo::set_counter>(),
        function<"call", &cpp_demo::call>(),
        function<"matches_utf8", &cpp_demo::matches_utf8>(),

        VODA_JS_WAITING("slow_add", &cpp_demo::slow_add),
        VODA_JS_WAITING("boxed", &cpp_demo::boxed),
        VODA_JS_WAITING("counter_later", &cpp_demo::counter_later),
        VODA_JS_WAITING("append_digit", &cpp_demo::append_digit),
        VODA_JS_WAITING("sleep", &cpp_demo::sleep),
        VODA_JS_WAITING("hello", &cpp_demo::hello),
        VODA_JS_WAITING("file_size", &cpp_demo::file_size),
        VODA_JS_WAITING("describe", &cpp_demo::describe),
        VODA_JS_WAITING("bytes", &cpp_demo::bytes),
        VODA_JS_WAITING("delay", &cpp_demo::delay),
        VODA_JS_WAITING("fail", &cpp_demo::fail),
        VODA_JS_WAITING("fail_now", &cpp_demo::fail_now),
        VODA_JS_WAITING("forget", &cpp_demo::forget),
        function<"inspect", &cpp_demo::inspect>(),
        function<"note", &cpp_demo::make_note>(),
        function<"report", &cpp_demo::make_report>(),
        function<"read_blob", &cpp_demo::read_blob>(),
        VODA_JS_WAITING("echo", &cpp_demo::echo),

        //  every arg_t<T> in every shape - see blocking_of() above
#define CPP_DEMO_ASYNC(X, T)                                                   \
  VODA_JS_WAITING("blocking_" X, &cpp_demo::blocking_of<T>),                   \
      VODA_JS_WAITING("ready_" X, &cpp_demo::ready_of<T>),                     \
      VODA_JS_WAITING("reject_" X, &cpp_demo::reject_of<T>)

        CPP_DEMO_ASYNC("bool", bool),
        CPP_DEMO_ASYNC("int8", int8_t),
        CPP_DEMO_ASYNC("uint8", uint8_t),
        CPP_DEMO_ASYNC("int16", int16_t),
        CPP_DEMO_ASYNC("uint16", uint16_t),
        CPP_DEMO_ASYNC("int32", int32_t),
        CPP_DEMO_ASYNC("uint32", uint32_t),
        CPP_DEMO_ASYNC("int64", int64_t),
        CPP_DEMO_ASYNC("float", float),
        CPP_DEMO_ASYNC("double", double),
        CPP_DEMO_ASYNC("string", voda::string),
        CPP_DEMO_ASYNC("std_string", std::string),
        CPP_DEMO_ASYNC("buffer", voda::buffer),
        CPP_DEMO_ASYNC("jsbuf", jsbuf),
        CPP_DEMO_ASYNC("json", voda::json),
        CPP_DEMO_ASYNC("var", var),
        CPP_DEMO_ASYNC("error", std::error_code),
        CPP_DEMO_ASYNC("options", options),
        CPP_DEMO_ASYNC("int8_array", typed_array<int8_t>),
        CPP_DEMO_ASYNC("uint8_array", typed_array<uint8_t>),
        CPP_DEMO_ASYNC("uint8_clamped_array", typed_array<uint8_clamped>),
        CPP_DEMO_ASYNC("int16_array", typed_array<int16_t>),
        CPP_DEMO_ASYNC("uint16_array", typed_array<uint16_t>),
        CPP_DEMO_ASYNC("int32_array", typed_array<int32_t>),
        CPP_DEMO_ASYNC("uint32_array", typed_array<uint32_t>),
        CPP_DEMO_ASYNC("int64_array", typed_array<int64_t>),
        CPP_DEMO_ASYNC("uint64_array", typed_array<uint64_t>),
        CPP_DEMO_ASYNC("float16_array", typed_array<float16_bits>),
        CPP_DEMO_ASYNC("float32_array", typed_array<float>),
        CPP_DEMO_ASYNC("float64_array", typed_array<double>),
#undef CPP_DEMO_ASYNC

        VODA_JS_WAITING("blocking_span", &cpp_demo::blocking_span),
        VODA_JS_WAITING("ready_span", &cpp_demo::ready_span),
        VODA_JS_WAITING("reject_span", &cpp_demo::reject_span),

        VODA_JS_WAITING("blocking_void", &cpp_demo::blocking_void),
        VODA_JS_WAITING("ready_void", &cpp_demo::ready_void),
        VODA_JS_WAITING("reject_void", &cpp_demo::reject_void),
    };

    return {entries, countof(entries)};
  }
};

//
//  a Web IDL class, like the URL and URLSearchParams globals: create() and
//  the web_* entries take the raw call as js_args and return a value. A
//  JS exception raised while converting an argument passes through
//  unchanged; missing arguments and a foreign 'this' throw TypeError.
//
class greeting final : public js_base<"greeting", "Web IDL style C++ class", 1> {
  voda::string name_;

  /// Getter of name.
  /// @param args The arguments of the call.
  /// @return The JS result, or an exception.
  [[nodiscard]] value name(js_args const &args) const { return value::from_string(args.ctx(), name_); }

  /// Setter of name. Throws what the conversion to a string throws.
  /// @param args The arguments of the call.
  /// @return The JS result, or an exception.
  [[nodiscard]] value set_name(js_args const &args) {
    auto text = args.usv(0);
    if (!text) [[unlikely]] {
      return value::exception();  //  toString() threw: pass it on
    }
    name_ = std::move(*text);
    return {};
  }

  /// Implements greet(whom).
  /// @param args The arguments of the call.
  /// @return The JS result, or an exception.
  [[nodiscard]] value greet(js_args const &args) const {
    auto const whom = args.usv(0);
    if (!whom) [[unlikely]] {
      return value::exception();
    }
    return value::from_string(args.ctx(), voda::string{"hello "} + *whom + " from " + name_);
  }

  /// Implements greeting.anonymous(), which makes a greeting without a name.
  /// @param args The arguments of the call.
  /// @return The JS result, or an exception.
  [[nodiscard]] static value anonymous(js_args const &args) {
    return value::attach(args.ctx(),
                         js_class<greeting>::newClass(args.ctx(), voda::make_unique<greeting>(voda::string{"anonymous"})));
  }

public:
  static constexpr int required_arguments = 1;  //  greeting.length, checked before create()

  /// Creates a greeting.
  /// @param name The name of the greeter.
  explicit greeting(voda::string name) noexcept : name_{std::move(name)} {}

  /// Implements new greeting(name). Returning nullptr with a JS exception pending fails the
  /// constructor.
  /// @param args The arguments of the call.
  /// @return The object, or nullptr.
  static voda::unique_ptr<greeting> create(js_args const &args) {
    auto name = args.usv(0);
    if (!name) [[unlikely]] {
      return nullptr;
    }
    if (name->empty()) [[unlikely]] {
      [[maybe_unused]] auto const thrown = js_throw_type_error(args.ctx(), "greeting: the name is empty");
      return nullptr;
    }
    return voda::make_unique<greeting>(std::move(*name));
  }

  /// Describes the JS functions and properties of this type.
  /// @return The entry table and its length.
  static entries_t get_entries() noexcept {
    static constexpr js_list_entry entries[] = {
        web_property<"name", &greeting::name, &greeting::set_name>(),
        web_function<"greet", &greeting::greet, 1>(),
        to_string_tag<"greeting">(),
    };
    return {entries, countof(entries)};
  }

  /// Lists the functions of the constructor, like greeting.anonymous().
  /// @return The entries.
  static entries_t get_static_entries() noexcept {
    static constexpr js_list_entry entries[] = {
        web_function<"anonymous", &greeting::anonymous>(),
    };
    return {entries, countof(entries)};
  }
};

using cpp_demo_js = js_class<cpp_demo>;
using greeting_js = js_class<greeting>;
using cpp_demo_module = js_module<"cpp_demo", cpp_demo_js, greeting_js>;
using cpp_demo_plugin = plugin_impl<cpp_demo_module>;
} // namespace js
} // namespace voda

//
//  the plugin ABI: voda loads <name>.plugin and calls these two
//
#ifdef __cplusplus
extern "C" {
#endif //__cplusplus

/// Creates the plugin. Voda calls it when the plugin is loaded. No C++ exception may leave a
/// plugin, so create_plugin() turns a failing constructor into a JS error.
/// @param ctx The JS context.
/// @return The plugin, or nullptr with a JS exception pending.
VODA_PLUGIN_EXPORTED voda::js::plugin *voda_plugin_create(JSContext *ctx) noexcept;
VODA_PLUGIN_EXPORTED voda::js::plugin *voda_plugin_create(JSContext *ctx) noexcept {
  return voda::js::create_plugin<voda::js::cpp_demo_plugin>(ctx);
}

/// Frees the plugin.
/// @param plugin The plugin from voda_plugin_create().
VODA_PLUGIN_EXPORTED void voda_plugin_free(voda::js::plugin *plugin) noexcept;
VODA_PLUGIN_EXPORTED void voda_plugin_free(voda::js::plugin *plugin) noexcept {
  voda::js::free_plugin(plugin);
}

#ifdef __cplusplus
}
#endif //__cplusplus
