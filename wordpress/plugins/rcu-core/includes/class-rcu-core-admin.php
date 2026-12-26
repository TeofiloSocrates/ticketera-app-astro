<?php

if (!defined('ABSPATH')) {
    exit;
}

class RCU_Core_Admin {

    /**
     * Registra los menús administrativos.
     */
    public static function init() {
        add_action('admin_menu', array(__CLASS__, 'register_menu'));
    }

    /**
     * Añade la página de diagnóstico.
     */
    public static function register_menu() {
        add_management_page(
            'RCU Core',
            'RCU Core',
            'manage_options',
            'rcu-core',
            array(__CLASS__, 'render_page')
        );
    }

    /**
     * Muestra el estado de la instalación.
     */
    public static function render_page() {
        if (!current_user_can('manage_options')) {
            wp_die(
                esc_html__('No tienes permisos para acceder a esta página.', 'rcu-core')
            );
        }

        $table_status = RCU_Core_DB::get_table_status();
        $db_version = get_option('rcu_core_db_version', 'No instalada');

        $all_tables_exist = !in_array(false, $table_status, true);
        ?>

        <div class="wrap">
            <h1>RCU Core</h1>

            <p>
                Diagnóstico de la infraestructura del sistema RCU.
            </p>

            <h2>Información general</h2>

            <table class="widefat striped" style="max-width: 800px;">
                <tbody>
                    <tr>
                        <th>Versión del plugin</th>
                        <td>
                            <?php echo esc_html(RCU_CORE_VERSION); ?>
                        </td>
                    </tr>

                    <tr>
                        <th>Versión de la base de datos</th>
                        <td>
                            <?php echo esc_html($db_version); ?>
                        </td>
                    </tr>

                    <tr>
                        <th>Prefijo de WordPress</th>
                        <td>
                            <code><?php global $wpdb; echo esc_html($wpdb->prefix); ?></code>
                        </td>
                    </tr>

                    <tr>
                        <th>Estado general</th>
                        <td>
                            <?php if ($all_tables_exist) : ?>
                                <span style="color: green; font-weight: bold;">
                                    Instalación correcta
                                </span>
                            <?php else : ?>
                                <span style="color: #b32d2e; font-weight: bold;">
                                    Instalación incompleta
                                </span>
                            <?php endif; ?>
                        </td>
                    </tr>
                </tbody>
            </table>

            <h2>Estado de las tablas</h2>

            <table class="widefat striped" style="max-width: 800px;">
                <thead>
                    <tr>
                        <th>Tabla</th>
                        <th>Estado</th>
                    </tr>
                </thead>

                <tbody>
                    <?php foreach ($table_status as $table_name => $exists) : ?>
                        <tr>
                            <td>
                                <code><?php echo esc_html($table_name); ?></code>
                            </td>

                            <td>
                                <?php if ($exists) : ?>
                                    <span style="color: green;">
                                        Disponible
                                    </span>
                                <?php else : ?>
                                    <span style="color: #b32d2e;">
                                        No encontrada
                                    </span>
                                <?php endif; ?>
                            </td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>

            <p>
                <strong>Nota:</strong>
                Esta pantalla solamente comprueba la infraestructura.
                No modifica órdenes, tickets, usuarios ni registros existentes.
            </p>
        </div>

        <?php
    }
}