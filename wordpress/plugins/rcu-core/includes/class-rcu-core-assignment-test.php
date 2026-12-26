<?php

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Herramienta temporal para probar las asignaciones de RCU Core.
 *
 * Limitada al ticket 654 y a los técnicos 3 y 4.
 * Las operaciones no modifican el estado global del ticket.
 */
class RCU_Core_Assignment_Test {

    const PAGE_SLUG = 'rcu-core-assignment-test';

    const TEST_TICKET_ID = 654;

    const STAFF_A_ID = 3;
    const STAFF_B_ID = 4;

    const ASSIGNMENT_A_ID = 1;
    const ASSIGNMENT_B_ID = 2;
    const ASSIGNMENT_WITHDRAW_ID = 4;

    public static function init() {
        add_action('admin_menu', array(__CLASS__, 'register_page'));

        add_action(
            'admin_post_rcu_core_assignment_test',
            array(__CLASS__, 'handle_action')
        );
    }

    public static function register_page() {
        add_submenu_page(
            'tools.php',
            'Pruebas de asignaciones RCU',
            'Pruebas de asignaciones RCU',
            'manage_options',
            self::PAGE_SLUG,
            array(__CLASS__, 'render_page')
        );
    }

    /**
     * Comprueba que la asignación pertenece al ticket y técnico esperados.
     */
    private static function validate_assignment($assignment_id, $staff_id) {

        $assignments = RCU_Core_Assignments::get_for_ticket(
            self::TEST_TICKET_ID
        );

        if (is_wp_error($assignments)) {
            return $assignments;
        }

        foreach ($assignments as $assignment) {

            if (
                (int) $assignment->id === (int) $assignment_id &&
                (int) $assignment->staff_user_id === (int) $staff_id
            ) {
                return true;
            }
        }

        return new WP_Error(
            'rcu_test_assignment_mismatch',
            'La asignación no pertenece al técnico o ticket de prueba esperado.'
        );
    }

    /**
     * Ejecuta una operación como el técnico propietario.
     *
     * Solo puede invocarse desde esta herramienta administrativa.
     * Restaura la identidad original incluso si ocurre una excepción.
     */
    private static function execute_as_staff($staff_id, $callback) {
    
        $original_user_id = get_current_user_id();
    
        if (
            !current_user_can('manage_options') ||
            !$original_user_id
        ) {
            return new WP_Error(
                'rcu_test_forbidden',
                'Operación de prueba no autorizada.'
            );
        }
    
        $staff = get_userdata($staff_id);
    
        if (!$staff) {
            return new WP_Error(
                'rcu_test_staff_not_found',
                'No se encontró el técnico de prueba.'
            );
        }
    
        try {
            wp_set_current_user($staff_id);
    
            return call_user_func($callback);
    
        } finally {
            wp_set_current_user($original_user_id);
        }
    }

    public static function handle_action() {

        if (!current_user_can('manage_options')) {
            wp_die('No tienes permisos para realizar esta operación.');
        }

        check_admin_referer('rcu_assignment_test_action');

        if (!class_exists('RCU_Core_Assignments')) {
            wp_die('RCU Core Assignments no está disponible.');
        }

        $operation = isset($_POST['rcu_test_operation'])
            ? sanitize_key(wp_unslash($_POST['rcu_test_operation']))
            : '';

        $result = null;

        switch ($operation) {

            /*
             * OPERACIONES ORIGINALES
             */

            case 'assign_a':

                $result = RCU_Core_Assignments::assign(
                    self::TEST_TICKET_ID,
                    self::STAFF_A_ID,
                    'Prueba temporal RCU Core: técnico A'
                );

                break;

            case 'assign_b':

                $result = RCU_Core_Assignments::assign(
                    self::TEST_TICKET_ID,
                    self::STAFF_B_ID,
                    'Prueba temporal RCU Core: técnico B'
                );

                break;

            case 'duplicate_a':

                $result = RCU_Core_Assignments::assign(
                    self::TEST_TICKET_ID,
                    self::STAFF_A_ID,
                    'Prueba temporal RCU Core: intento duplicado'
                );

                break;
            /*
             * ACEPTAR ASIGNACIÓN A
             */

            case 'accept_a':

                $result = self::validate_assignment(
                    self::ASSIGNMENT_A_ID,
                    self::STAFF_A_ID
                );

                if (!is_wp_error($result)) {

                    $result = self::execute_as_staff(
                        self::STAFF_A_ID,
                        function () {
                            return RCU_Core_Assignments::accept(
                                self::ASSIGNMENT_A_ID
                            );
                        }
                    );
                }

                break;

            /*
             * ACEPTAR ASIGNACIÓN B
             */

            case 'accept_b':

                $result = self::validate_assignment(
                    self::ASSIGNMENT_B_ID,
                    self::STAFF_B_ID
                );

                if (!is_wp_error($result)) {

                    $result = self::execute_as_staff(
                        self::STAFF_B_ID,
                        function () {
                            return RCU_Core_Assignments::accept(
                                self::ASSIGNMENT_B_ID
                            );
                        }
                    );
                }

                break;

            /*
             * COMPLETAR PARTICIPACIÓN DEL TÉCNICO A
             */

            case 'complete_a':

                $result = self::validate_assignment(
                    self::ASSIGNMENT_A_ID,
                    self::STAFF_A_ID
                );

                if (!is_wp_error($result)) {

                    $result = self::execute_as_staff(
                        self::STAFF_A_ID,
                        function () {
                            return RCU_Core_Assignments::complete(
                                self::ASSIGNMENT_A_ID
                            );
                        }
                    );
                }

                break;

            /*
             * RETIRAR ASIGNACIÓN B COMO ADMINISTRADOR
             */

            case 'remove_b':

                $result = self::validate_assignment(
                    self::ASSIGNMENT_B_ID,
                    self::STAFF_B_ID
                );

                if (!is_wp_error($result)) {

                    $result = RCU_Core_Assignments::remove(
                        self::ASSIGNMENT_B_ID,
                        'Retiro administrativo de prueba'
                    );
                }

                break;
                
            /*
             * RETIRO VOLUNTARIO DEL TÉCNICO A
             */
            
            case 'withdraw_a':
            
                $result = self::validate_assignment(
                    self::ASSIGNMENT_WITHDRAW_ID,
                    self::STAFF_A_ID
                );
            
                if (!is_wp_error($result)) {
            
                    $result = self::execute_as_staff(
                        self::STAFF_A_ID,
                        function () {
                            return RCU_Core_Assignments::withdraw_own(
                                self::ASSIGNMENT_WITHDRAW_ID
                            );
                        }
                    );
                }
            
                break;
                
            /*
             * INTENTO DE RETIRO DE UNA ASIGNACIÓN AJENA
             * El técnico B intenta retirar la asignación del técnico A.
             */
            
            case 'withdraw_other':
            
                $result = self::validate_assignment(
                    5,
                    self::STAFF_A_ID
                );
            
                if (!is_wp_error($result)) {
            
                    $result = self::execute_as_staff(
                        self::STAFF_B_ID,
                        function () {
                            return RCU_Core_Assignments::withdraw_own(5);
                        }
                    );
                }
            
                break;
                
            /*
             * INTENTO DE COMPLETAR UNA ASIGNACIÓN AJENA
             * El técnico B intenta completar la asignación del técnico A.
             */
            
            case 'complete_other':
            
                $result = self::validate_assignment(
                    5,
                    self::STAFF_A_ID
                );
            
                if (!is_wp_error($result)) {
            
                    $result = self::execute_as_staff(
                        self::STAFF_B_ID,
                        function () {
                            return RCU_Core_Assignments::complete(5);
                        }
                    );
                }
            
                break;
                
            case 'accept_completed_a':
                $validation = self::validate_assignment(
                    self::ASSIGNMENT_A_ID,
                    self::STAFF_A_ID
                );
            
                if (is_wp_error($validation)) {
                    $result = $validation;
                    break;
                }
            
                $result = self::execute_as_staff(
                    self::STAFF_A_ID,
                    function () {
                        return RCU_Core_Assignments::accept(
                            self::ASSIGNMENT_A_ID
                        );
                    }
                );
                break;
                
            /*
             * INTENTO ADMINISTRATIVO DE RETIRAR UNA ASIGNACIÓN COMPLETADA
             */
            
            case 'remove_completed_a':
            
                $result = self::validate_assignment(
                    self::ASSIGNMENT_A_ID,
                    self::STAFF_A_ID
                );
            
                if (!is_wp_error($result)) {
            
                    $result = RCU_Core_Assignments::remove(
                        self::ASSIGNMENT_A_ID,
                        'Prueba: intento de retirar una asignación completada'
                    );
                }
            
                break;
                
            /*
             * INTENTO DE ACEPTAR UNA ASIGNACIÓN RETIRADA
             */
            
            case 'accept_removed_b':
            
                $result = self::validate_assignment(
                    self::ASSIGNMENT_B_ID,
                    self::STAFF_B_ID
                );
            
                if (!is_wp_error($result)) {
            
                    $result = self::execute_as_staff(
                        self::STAFF_B_ID,
                        function () {
                            return RCU_Core_Assignments::accept(
                                self::ASSIGNMENT_B_ID
                            );
                        }
                    );
                }
            
                break;
                
            case 'complete_removed_b':
            
                $result = self::validate_assignment(
                    self::ASSIGNMENT_B_ID,
                    self::STAFF_B_ID
                );
            
                if (!is_wp_error($result)) {
            
                    $result = self::execute_as_staff(
                        self::STAFF_B_ID,
                        function () {
                            return RCU_Core_Assignments::complete(
                                self::ASSIGNMENT_B_ID
                            );
                        }
                    );
                }
            
                break;

            default:

                $result = new WP_Error(
                    'rcu_test_invalid_operation',
                    'Operación de prueba no válida.'
                );
        }

        if (is_wp_error($result)) {

            $message = 'ERROR [' . $result->get_error_code() . ']: '
                . $result->get_error_message();

        } else {

            $message = 'OPERACIÓN CORRECTA.';

            if (is_numeric($result) && (int) $result > 0) {
                $message .= ' ID de asignación: ' . absint($result);
            }
        }

        $url = add_query_arg(
            array(
                'page' => self::PAGE_SLUG,
                'rcu_test_result' => $message,
            ),
            admin_url('tools.php')
        );

        wp_safe_redirect($url);
        exit;
    }

    public static function render_page() {

        if (!current_user_can('manage_options')) {
            wp_die('No tienes permisos para acceder a esta página.');
        }

        $assignments = RCU_Core_Assignments::get_for_ticket(
            self::TEST_TICKET_ID
        );

        global $wpdb;

        $events_table = $wpdb->prefix . 'rcu_ticket_events';

        $events = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT id, event_type, from_status, to_status,
                        actor_user_id, payload, created_at
                 FROM {$events_table}
                 WHERE ticket_id = %d
                 ORDER BY id DESC
                 LIMIT 30",
                self::TEST_TICKET_ID
            )
        );

        ?>

        <div class="wrap">

            <h1>Pruebas temporales de asignaciones RCU Core</h1>

            <div class="notice notice-warning">
                <p>
                    Herramienta exclusiva para pruebas.
                    Las operaciones crean registros permanentes
                    en las tablas de RCU Core.
                </p>
                <p>
                    Las operaciones de aceptación y finalización
                    simulan al técnico propietario de la asignación.
                    La identidad del administrador se restaura
                    después de cada operación.
                </p>
            </div>

            <?php

            if (isset($_GET['rcu_test_result'])) {

                $message = sanitize_text_field(
                    wp_unslash($_GET['rcu_test_result'])
                );

                $is_error = strpos($message, 'ERROR [') === 0;

                ?>

                <div class="notice <?php echo $is_error ? 'notice-error' : 'notice-success'; ?> is-dismissible">
                    <p><?php echo esc_html($message); ?></p>
                </div>

                <?php
            }

            ?>

            <h2>Datos de la prueba</h2>

            <table class="widefat striped" style="max-width:700px">
                <tbody>
                    <tr>
                        <th>Ticket</th>
                        <td>654</td>
                    </tr>
                    <tr>
                        <th>Técnico A</th>
                        <td>staff (ID 3)</td>
                    </tr>
                    <tr>
                        <th>Técnico B</th>
                        <td>staff-2 (ID 4)</td>
                    </tr>
                    <tr>
                        <th>Asignación A</th>
                        <td>#1</td>
                    </tr>
                    <tr>
                        <th>Asignación B</th>
                        <td>#2</td>
                    </tr>
                </tbody>
            </table>

            <h2>Operaciones de asignación</h2>

            <?php

            self::render_button(
                'assign_a',
                'Asignar técnico A',
                'button button-primary'
            );

            self::render_button(
                'assign_b',
                'Asignar técnico B',
                'button button-primary'
            );

            self::render_button(
                'duplicate_a',
                'Intentar duplicar técnico A',
                'button button-secondary'
            );

            ?>

            <hr>

            <h2>Gestión del ciclo de vida</h2>

            <h3>Técnico A — Asignación #1</h3>

            <?php

            self::render_button(
                'accept_a',
                'Aceptar asignación A',
                'button button-primary'
            );

            self::render_button(
                'complete_a',
                'Completar participación A',
                'button button-primary'
            );
            
            self::render_button(
                'accept_completed_a',
                'Intentar aceptar nuevamente asignación A (ya completada)',
                'button button-secondary'
            );
            
            self::render_button(
                'remove_completed_a',
                'Intentar retirar asignación A completada (administrador)',
                'button button-secondary'
            );

            ?>

            <h3>Técnico B — Asignación #2</h3>

            <?php

            self::render_button(
                'accept_b',
                'Aceptar asignación B',
                'button button-primary'
            );
            
            self::render_button(
                'accept_removed_b',
                'Intentar aceptar nuevamente asignación B (ya retirada)',
                'button button-secondary'
            );
            
            self::render_button(
                'complete_removed_b',
                'Intentar completar asignación B (ya retirada)',
                'button button-secondary'
            );

            self::render_button(
                'remove_b',
                'Retirar asignación B (administrador)',
                'button button-secondary'
            );
            
            self::render_button(
                'withdraw_a',
                'Retiro voluntario A (técnico)',
                'button button-primary'
            );
            
            self::render_button(
                'withdraw_other',
                'Intentar retirar asignación A como técnico B',
                'button button-secondary'
            );
            
            self::render_button(
                'complete_other',
                'Intentar completar asignación A como técnico B',
                'button button-secondary'
            );

            ?>

            <div class="notice notice-info inline">
                <p>
                    Ejecuta las operaciones según el orden indicado.
                    Completar A requiere que A esté en accepted.
                    Retirar B permite los estados active o accepted.
                </p>
            </div>

            <h2>Asignaciones actuales del ticket 654</h2>

            <?php if (is_wp_error($assignments)) : ?>

                <p>
                    <?php echo esc_html($assignments->get_error_message()); ?>
                </p>

            <?php elseif (empty($assignments)) : ?>

                <p>Todavía no existen asignaciones.</p>

            <?php else : ?>

                <table class="widefat striped">

                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Técnico</th>
                            <th>Estado</th>
                            <th>Asignado</th>
                            <th>Aceptado</th>
                            <th>Finalizado</th>
                        </tr>
                    </thead>

                    <tbody>

                        <?php foreach ($assignments as $assignment) : ?>

                            <tr>
                                <td><?php echo esc_html($assignment->id); ?></td>

                                <td>
                                    <?php echo esc_html($assignment->staff_name); ?>
                                    (<?php echo esc_html($assignment->staff_user_id); ?>)
                                </td>

                                <td>
                                    <?php echo esc_html($assignment->assignment_status); ?>
                                </td>

                                <td>
                                    <?php echo esc_html($assignment->assigned_at); ?>
                                </td>

                                <td>
                                    <?php echo esc_html($assignment->accepted_at ?: '—'); ?>
                                </td>

                                <td>
                                    <?php echo esc_html($assignment->ended_at ?: '—'); ?>
                                </td>
                            </tr>

                        <?php endforeach; ?>

                    </tbody>

                </table>

            <?php endif; ?>

            <h2>Últimos eventos del ticket</h2>

            <?php if (empty($events)) : ?>

                <p>No hay eventos registrados.</p>

            <?php else : ?>

                <table class="widefat striped">

                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Evento</th>
                            <th>Estado anterior</th>
                            <th>Estado nuevo</th>
                            <th>Usuario</th>
                            <th>Fecha</th>
                        </tr>
                    </thead>

                    <tbody>

                        <?php foreach ($events as $event) : ?>

                            <tr>
                                <td><?php echo esc_html($event->id); ?></td>

                                <td>
                                    <?php echo esc_html($event->event_type); ?>
                                </td>

                                <td>
                                    <?php echo esc_html($event->from_status ?: '—'); ?>
                                </td>

                                <td>
                                    <?php echo esc_html($event->to_status ?: '—'); ?>
                                </td>

                                <td>
                                    <?php echo esc_html($event->actor_user_id ?: '—'); ?>
                                </td>

                                <td>
                                    <?php echo esc_html($event->created_at); ?>
                                </td>
                            </tr>

                        <?php endforeach; ?>

                    </tbody>

                </table>

            <?php endif; ?>

        </div>

        <?php
    }

    private static function render_button($operation, $label, $class) {
        ?>

        <form method="post"
              action="<?php echo esc_url(admin_url('admin-post.php')); ?>"
              style="display:inline-block; margin:0 8px 8px 0">

            <input
                type="hidden"
                name="action"
                value="rcu_core_assignment_test"
            >

            <input
                type="hidden"
                name="rcu_test_operation"
                value="<?php echo esc_attr($operation); ?>"
            >

            <?php wp_nonce_field('rcu_assignment_test_action'); ?>

            <button type="submit" class="<?php echo esc_attr($class); ?>">
                <?php echo esc_html($label); ?>
            </button>

        </form>

        <?php
    }
}

RCU_Core_Assignment_Test::init();