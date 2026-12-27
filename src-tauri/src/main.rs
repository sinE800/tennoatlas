// Empêche l'ouverture d'une console Windows en version de production.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tennoatlas_lib::run();
}
