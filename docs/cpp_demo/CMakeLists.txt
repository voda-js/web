#
#  (c) 2026 voda.dev, Sofia (BG)
#  All rights reserved.
#
#  cpp_demo - minimal voda plugin and host program, built against the installed SDK only
#
#  cmake -S docs/cpp_demo -B docs/cpp_demo/build \
#        -DVODA_ROOT=<prefix>
#  cmake --build docs/cpp_demo/build
#
cmake_minimum_required(VERSION 3.20)
project(cpp_demo LANGUAGES CXX)

#  the voda headers need C++23
set(CMAKE_CXX_STANDARD 23)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

#  the install prefix: the folder with include/ and lib/ side by side
if (NOT VODA_ROOT)
    set(VODA_ROOT "$ENV{VODA_ROOT}")
endif()
if (NOT VODA_ROOT)
    message(FATAL_ERROR "Set VODA_ROOT to the voda install prefix (the folder containing include/ and lib/)")
endif()

# VODA_ROOT already names the target SDK, including when cross-compiling.
find_path(VODA_INCLUDE_DIR core_js.hpp HINTS "${VODA_ROOT}/include" NO_DEFAULT_PATH NO_CMAKE_FIND_ROOT_PATH REQUIRED)
find_library(VODA_LIBRARY NAMES voda HINTS "${VODA_ROOT}/lib" NO_DEFAULT_PATH NO_CMAKE_FIND_ROOT_PATH REQUIRED)

#  a MODULE is only loaded at run time, nothing links it
add_library(cpp_demo MODULE plugin.cpp)

target_include_directories(cpp_demo PRIVATE "${VODA_INCLUDE_DIR}")
target_link_libraries(cpp_demo PRIVATE "${VODA_LIBRARY}")

#  cpp_demo.plugin: hidden symbols, and the rpath that finds libvoda
set_target_properties(cpp_demo PROPERTIES
    PREFIX ""
    SUFFIX ".plugin"
    CXX_VISIBILITY_PRESET hidden
    VISIBILITY_INLINES_HIDDEN ON
    BUILD_RPATH "${VODA_ROOT}/lib"
    INSTALL_RPATH "${VODA_ROOT}/lib"
)

#  cpp_demo_host: a program that runs scripts through the C API (voda_js.h)
add_executable(cpp_demo_host host.cpp)
target_include_directories(cpp_demo_host PRIVATE "${VODA_INCLUDE_DIR}")
target_link_libraries(cpp_demo_host PRIVATE "${VODA_LIBRARY}")
set_target_properties(cpp_demo_host PROPERTIES
    BUILD_RPATH "${VODA_ROOT}/lib"
    INSTALL_RPATH "${VODA_ROOT}/lib"
)

#  optional: cmake --install ... -DCMAKE_INSTALL_PREFIX=<prefix> puts it next to libvoda
if (WIN32)
    install(TARGETS cpp_demo DESTINATION bin)
else()
    install(TARGETS cpp_demo DESTINATION lib)
endif()
