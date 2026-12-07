// Jangan munculkan jendela konsol di Windows versi rilis.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    questlog_lib::run()
}
