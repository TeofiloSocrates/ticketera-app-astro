<?php

if (!defined('ABSPATH')) {
    exit;
}

/**
 * API REST para la gestión de asignaciones RCU Core.
 */
class RCU_Core_REST {

    /**
     * Registrar rutas.
     */
    public static function init() {
        add_action('rest_api_init', array(__CLASS__, 'register_routes'));
    }

    /**
     * Registrar endpoints.
     */
    public static function register_routes() {

        $operations = array(
            'accept' => 'accept_assignment',
            'complete' => 'complete_assignment',
            'withdraw' => 'withdraw_assignment',
        );

        foreach ($operations as $operation => $callback) {
            register_rest_route(
                'ticketera/v1/api',
                '/assignments/(?P<id>\d+)/' . $operation,
                array(
                    'methods' => WP_REST_Server::CREATABLE,
                    'callback' => array(__CLASS__, $callback),
                    'permission_callback' => array(__CLASS__, 'check_staff_permission'),
                    'args' => array(
                        'id' => array(
                            'required' => true,
                            'validate_callback' => function ($value) {
                                return absint($value) > 0;
                            },
                        ),
                    ),
                )
            );
        }
    }

    /**
     * Comprobar permisos para operaciones propias del técnico.
     */
    public static function check_staff_permission() {
    
        if (!is_user_logged_in()) {
            return new WP_Error(
                'rcu_rest_unauthorized',
                'Debes iniciar sesión.',
                array('status' => 401)
            );
        }
    
        $user = wp_get_current_user();
    
        $is_staff = in_array(
            'freshcoffee_staff',
            (array) $user->roles,
            true
        );
    
        if (
            !current_user_can('manage_options') &&
            !current_user_can('rcu_receive_tickets') &&
            !$is_staff
        ) {
            return new WP_Error(
                'rcu_rest_forbidden',
                'No tienes permisos para gestionar tus asignaciones.',
                array('status' => 403)
            );
        }
    
        return true;
    }
    
    /**
     * Comprobar permisos para operaciones administrativas.
     */
    public static function check_manage_permission() {
    
        if (!is_user_logged_in()) {
            return new WP_Error(
                'rcu_rest_unauthorized',
                'Debes iniciar sesión.',
                array('status' => 401)
            );
        }
    
        if (
            !current_user_can('manage_options') &&
            !current_user_can('assign_rcu_tickets')
        ) {
            return new WP_Error(
                'rcu_rest_forbidden',
                'No tienes permisos administrativos para gestionar asignaciones.',
                array('status' => 403)
            );
        }
    
        return true;
    }

    private static function execute($result, $assignment_id, $message) {

        if (is_wp_error($result)) {

            $error_data = $result->get_error_data();
            $status = 400;

            // Conservar el código HTTP proporcionado por el error original.
            if (
                is_array($error_data) &&
                isset($error_data['status']) &&
                is_numeric($error_data['status'])
            ) {
                $status = absint($error_data['status']);
            } else {

                // Compatibilidad con los códigos de error existentes.
                $error_code = $result->get_error_code();

                if (in_array(
                    $error_code,
                    array('rcu_forbidden', 'rcu_assignment_forbidden'),
                    true
                )) {
                    $status = 403;
                } elseif ($error_code === 'rcu_not_logged_in') {
                    $status = 401;
                } elseif (in_array(
                    $error_code,
                    array('rcu_invalid_assignment_transition', 'rcu_duplicate_assignment', 'rcu_ticket_terminal',), true)) {
                    $status = 409;
                } elseif (in_array(
                    $error_code,
                    array('rcu_assignment_not_found', 'rcu_invalid_ticket', 'rcu_invalid_order',), true)) {
                    $status = 404;
                }
            }
            return new WP_Error($result->get_error_code(), $result->get_error_message(), array('status' => $status));
        }

        return new WP_REST_Response(
            array(
                'success' => true,
                'assignment_id' => absint($assignment_id),
                'message' => $message,
            ),
            200
        );
    }

    /**
     * Aceptar una asignación propia.
     */
    public static function accept_assignment($request) {

        $id = absint($request['id']);

        $result = RCU_Core_Assignments::accept($id);

        return self::execute(
            $result,
            $id,
            'Asignación aceptada correctamente.'
        );
    }

    /**
     * Completar participación propia.
     */
    public static function complete_assignment($request) {

        $id = absint($request['id']);

        $result = RCU_Core_Assignments::complete($id);

        return self::execute(
            $result,
            $id,
            'Participación completada correctamente.'
        );
    }

    /**
     * Retirar una asignación propia todavía no aceptada.
     */
    public static function withdraw_assignment($request) {

        $id = absint($request['id']);

        $result = RCU_Core_Assignments::withdraw_own($id);

        return self::execute(
            $result,
            $id,
            'Asignación retirada correctamente.'
        );
    }

    /**
     * Retirar una asignación como administrador.
     */
    public static function remove_assignment($request) {

        if (
            !current_user_can('manage_options') &&
            !current_user_can('assign_rcu_tickets')
        ) {
            return new WP_Error(
                'rcu_forbidden',
                'No tienes permisos para retirar esta asignación.',
                array('status' => 403)
            );
        }

        $id = absint($request['id']);
        $reason = sanitize_textarea_field(
            $request->get_param('reason') ?? ''
        );

        $result = RCU_Core_Assignments::remove($id, $reason);

        return self::execute(
            $result,
            $id,
            'Asignación retirada por administración.'
        );
    }
}