<?php
/**
 * Plugin Name: RCU Core
 * Plugin URI: https://rcuticket.cyou
 * Description: Núcleo del sistema de gestión de órdenes y tickets del RCU.
 * Version: 1.1.0
 * Author: RCU
 * Text Domain: rcu-core
 * Requires at least: 6.0
 * Requires PHP: 7.4
 */

if (!defined('ABSPATH')) {
    exit;
}

define('RCU_CORE_VERSION', '1.1.0');
define('RCU_CORE_FILE', __FILE__);
define('RCU_CORE_PATH', plugin_dir_path(__FILE__));
define('RCU_CORE_URL', plugin_dir_url(__FILE__));

require_once RCU_CORE_PATH . 'includes/class-rcu-core-db.php';
require_once RCU_CORE_PATH . 'includes/class-rcu-core-admin.php';
require_once RCU_CORE_PATH . 'includes/class-rcu-core-assignments.php';
require_once RCU_CORE_PATH . 'includes/class-rcu-core-rest.php';
require_once RCU_CORE_PATH . 'includes/class-rcu-core-otp.php';
require_once RCU_CORE_PATH . 'includes/class-rcu-core-assignment-test.php';

/**
 * Inicialización del plugin.
 */
function rcu_core_init() {
    RCU_Core_Admin::init();
    RCU_Core_REST::init();
    RCU_Core_OTP::init();
}
add_action('plugins_loaded', 'rcu_core_init');

/**
 * Instalación inicial.
 */
function rcu_core_activate() {
    $result = RCU_Core_DB::install();

    if (is_wp_error($result)) {
        wp_die(
            esc_html($result->get_error_message()),
            esc_html__('Error al instalar RCU Core', 'rcu-core'),
            array('back_link' => true)
        );
    }
}
register_activation_hook(__FILE__, 'rcu_core_activate');

/**
 * Actualización controlada de la estructura.
 */
function rcu_core_maybe_upgrade() {
    if (!current_user_can('manage_options')) {
        return;
    }

    $installed_version = get_option('rcu_core_db_version', '');

    if ($installed_version !== RCU_CORE_VERSION) {
        $result = RCU_Core_DB::install();

        if (is_wp_error($result)) {
            error_log(
                'RCU Core: ' . $result->get_error_message()
            );
        }
    }
}
add_action('admin_init', 'rcu_core_maybe_upgrade');