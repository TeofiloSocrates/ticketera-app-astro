<?php

if (!defined('ABSPATH')) {
    exit;
}
/**
 * Gestión de asignaciones múltiples de técnicos.
 * Estados:
 * - active: asignado, todavía no aceptado.
 * - accepted: el técnico aceptó la asignación.
 * - completed: el técnico terminó su participación.
 * - removed: el técnico fue retirado de la asignación.
 * Este módulo NO modifica el estado global del ticket.
 */
class RCU_Core_Assignments {
    /**Tabla de asignaciones.*/
    private static function table() {
        return RCU_Core_DB::table('assignments');
    }
    /**Comprueba permisos administrativos.*/
    private static function can_manage() {
        return current_user_can('manage_options') || current_user_can('assign_rcu_tickets');
    }
    /**Comprueba si un usuario puede trabajar como técnico.*/
    private static function is_staff($user_id) {
        $user = get_userdata(absint($user_id));
        if (!$user) {
            return false;
        }
        $allowed_roles = apply_filters('rcu_core_staff_roles', array('administrator', 'freshcoffee_staff'));
        if (array_intersect((array) $allowed_roles, (array) $user->roles)) {
            return true;
        }
        return user_can($user, 'rcu_receive_tickets');
    }
    /**Comprueba que exista un ticket válido y publicado.*/
    private static function validate_ticket($ticket_id) {
        $ticket_id = absint($ticket_id);
        $ticket = $ticket_id ? get_post($ticket_id) : null;
        if (!$ticket || $ticket->post_type !== 'ticket_order_item' || $ticket->post_status !== 'publish') {
            return new WP_Error('rcu_invalid_ticket', 'El ticket indicado no existe, no está publicado o no es válido.');
        }
        return true;
    }
    /**Inicia una transacción.*/
    private static function begin_transaction() {
        global $wpdb;

        $result = $wpdb->query('START TRANSACTION');

        if ($result === false) {
            return new WP_Error(
                'rcu_transaction_start_error',
                'No se pudo iniciar la transacción de la operación.'
            );
        }

        return true;
    }
    /**Confirma una transacción.*/
    private static function commit_transaction() {
        global $wpdb;

        $result = $wpdb->query('COMMIT');

        if ($result === false) {
            $wpdb->query('ROLLBACK');

            return new WP_Error(
                'rcu_transaction_commit_error',
                'No se pudo confirmar la operación en la base de datos.'
            );
        }

        return true;
    }
    /**Bloquea la fila del ticket para serializar las asignaciones concurrentes que afectan al mismo ticket. Debe ejecutarse dentro de una transacción.*/
    private static function lock_ticket($ticket_id) {
        global $wpdb;
        $post_id = $wpdb->get_var(
            $wpdb->prepare(
                "SELECT ID
                 FROM {$wpdb->posts}
                 WHERE ID = %d
                   AND post_type = %s
                   AND post_status = 'publish'
                 FOR UPDATE",
                absint($ticket_id),
                'ticket_order_item'
            )
        );
        if ($wpdb->last_error !== '') {
            return new WP_Error(
                'rcu_ticket_lock_error',
                'No se pudo bloquear el Item en la base de datos.'
            );
        }
        if (!$post_id) {
            return new WP_Error(
                'rcu_invalid_ticket',
                'El ticket no existe o dejó de estar disponible.'
            );
        }
        return true;
    }
    /**Bloquea la fila de la orden para serializar las operaciones que modifican cualquiera de sus Items. Debe ejecutarse dentro de una transacción y antes de lock_ticket().*/
    private static function lock_order($order_id) {
        global $wpdb;
        $order_id = absint($order_id);
        if (!$order_id) {
            return new WP_Error('rcu_invalid_order', 'El identificador de la orden no es válido.');
        }
        $post_id = $wpdb->get_var(
            $wpdb->prepare(
                "SELECT ID
                FROM {$wpdb->posts}
                WHERE ID = %d
                AND post_type = %s
                FOR UPDATE",
                $order_id,
                'ticket_order'
            )
        );
        
        if ($wpdb->last_error !== '') {
            return new WP_Error(
                'rcu_order_lock_error',
                'No se pudo bloquear la orden en la base de datos.'
            );
        }
        if (!$post_id) {
            return new WP_Error('rcu_order_lock_error', 'La orden no existe o dejó de estar disponible.');
        }
        return true;
    }
    /** Obtiene el estado global del ticket. Se utiliza el campo ACF status. Si ACF no está disponible, se consulta directamente el metadato.*/
    private static function get_ticket_status($ticket_id) {
        if (function_exists('get_field')) {
            $status = get_field('status', $ticket_id);
        } else {
            $status = get_post_meta($ticket_id, 'status', true);
        }
        return strtolower(trim((string) $status));
    }
    /**Comprueba que el ticket admita nuevas asignaciones.*/
    private static function validate_assignable_ticket($ticket_id) {
        $status = self::get_ticket_status($ticket_id);
        if (in_array($status, array('closed', 'cancelled'), true)) {
            return new WP_Error('rcu_ticket_terminal', 'No se pueden crear asignaciones para un ticket cerrado o cancelado.');
        }
        return true;
    }
    /**Registra un evento en el historial.*/
    private static function record_event($ticket_id, $event_type, $from_status = null, $to_status = null, $payload = array()) {
        global $wpdb;
        $actor_id = get_current_user_id();
        $result = $wpdb->insert(
            RCU_Core_DB::table('ticket_events'),
            array(
                'ticket_id' => absint($ticket_id),
                'event_type' => sanitize_key($event_type),
                'from_status' => $from_status,
                'to_status' => $to_status,
                'actor_user_id' => $actor_id ? $actor_id : null,
                'payload' => wp_json_encode($payload),
                'created_at' => current_time('mysql'),
            ),
            array('%d', '%s', '%s', '%s', '%d', '%s', '%s')
        );
        if ($result === false) {
            return new WP_Error('rcu_event_error', 'No se pudo registrar el evento en el historial.');
        }
        return (int) $wpdb->insert_id;
    }
    /**
     * Asigna un técnico a un ticket.
     *
     * Permite varios técnicos por ticket, pero impide que un mismo técnico
     * tenga más de una asignación activa o aceptada.
     *
     * Orden de bloqueo:
     * 1. Orden.
     * 2. Item.
     * 3. Comprobación de asignaciones duplicadas.
     *
     * @return int|WP_Error ID de asignación o error.
     */
    public static function assign($ticket_id, $staff_user_id, $notes = '') {
        global $wpdb;

        // 1. Verificar permisos.
        if (!self::can_manage()) {
            return new WP_Error(
                'rcu_forbidden',
                'No tienes permisos para asignar técnicos.'
            );
        }

        // 2. Normalizar identificadores.
        $ticket_id = absint($ticket_id);
        $staff_user_id = absint($staff_user_id);

        // 3. Validar el Item.
        $valid_ticket = self::validate_ticket($ticket_id);

        if (is_wp_error($valid_ticket)) {
            return $valid_ticket;
        }

        // 4. Validar el técnico.
        if (!self::is_staff($staff_user_id)) {
            return new WP_Error(
                'rcu_invalid_staff',
                'El usuario seleccionado no tiene un rol de técnico permitido.'
            );
        }

        // 5. Obtener y validar la orden asociada.
        $order_id = absint(get_field('order_id', $ticket_id, false));

        if (
            !$order_id ||
            get_post_type($order_id) !== 'ticket_order'
        ) {
            return new WP_Error(
                'rcu_invalid_order',
                'El Item no tiene una orden válida asociada.'
            );
        }

        $table = self::table();

        // 6. Iniciar transacción.
        $transaction = self::begin_transaction();

        if (is_wp_error($transaction)) {
            return $transaction;
        }

        // Función local para revertir y limpiar cachés.
        $rollback = function($error) use ($wpdb, $ticket_id, $order_id) {
            $wpdb->query('ROLLBACK');
            clean_post_cache($ticket_id);
            clean_post_cache($order_id);
            return $error;
        };

        // 7. Bloquear primero la orden.
        $locked_order = self::lock_order($order_id);

        if (is_wp_error($locked_order)) {
            return $rollback($locked_order);
        }

        // 8. Bloquear después el Item.
        $locked_ticket = self::lock_ticket($ticket_id);

        if (is_wp_error($locked_ticket)) {
            return $rollback($locked_ticket);
        }

        // 9. Limpiar caché después de adquirir ambos bloqueos.
        clean_post_cache($ticket_id);

        // 10. Verificar que el Item siga perteneciendo a la misma orden.
        $current_order_id = absint(
            get_field('order_id', $ticket_id, false)
        );

        if ($current_order_id !== $order_id) {
            return $rollback(
                new WP_Error(
                    'rcu_order_changed',
                    'La orden asociada al Item cambió durante la operación.'
                )
            );
        }

        // 11. Verificar que el Item continúe siendo asignable.
        $assignable = self::validate_assignable_ticket($ticket_id);

        if (is_wp_error($assignable)) {
            return $rollback($assignable);
        }

        // 12. Comprobar asignaciones duplicadas después de los bloqueos.
        $existing = $wpdb->get_var(
            $wpdb->prepare(
                "SELECT id
                FROM {$table}
                WHERE ticket_id = %d
                AND staff_user_id = %d
                AND assignment_status IN ('active', 'accepted')
                LIMIT 1
                FOR UPDATE",
                $ticket_id,
                $staff_user_id
            )
        );
        
        if ($wpdb->last_error !== '') {
            return $rollback(
                new WP_Error(
                    'rcu_assignment_query_error',
                    'No se pudo comprobar si el técnico ya tiene una asignación activa.'
                )
            );
        }

        if ($existing) {
            return $rollback(
                new WP_Error(
                    'rcu_duplicate_assignment',
                    'Este técnico ya tiene una asignación activa para el ticket.'
                )
            );
        }

        // 13. Preparar los datos de la asignación.
        $now = current_time('mysql');

        // 14. Insertar la asignación.
        $inserted = $wpdb->insert(
            $table,
            array(
                'ticket_id' => $ticket_id,
                'staff_user_id' => $staff_user_id,
                'assigned_by' => get_current_user_id(),
                'assignment_status' => 'active',
                'assigned_at' => $now,
                'created_at' => $now,
                'notes' => sanitize_textarea_field($notes),
            ),
            array(
                '%d',
                '%d',
                '%d',
                '%s',
                '%s',
                '%s',
                '%s',
            )
        );

        if ($inserted !== 1) {
            return $rollback(
                new WP_Error(
                    'rcu_assignment_insert_error',
                    'No se pudo crear la asignación.'
                )
            );
        }

        $assignment_id = (int) $wpdb->insert_id;

        // 15. Registrar el evento.
        $event = self::record_event(
            $ticket_id,
            'assignment_added',
            null,
            'active',
            array(
                'assignment_id' => $assignment_id,
                'staff_user_id' => $staff_user_id,
            )
        );

        if (is_wp_error($event)) {
            return $rollback($event);
        }

        // 16. Confirmar la transacción.
        $committed = self::commit_transaction();

        if (is_wp_error($committed)) {
            clean_post_cache($ticket_id);
            clean_post_cache($order_id);

            return $committed;
        }

        // 17. Limpiar cachés después del COMMIT.
        clean_post_cache($ticket_id);
        clean_post_cache($order_id);

        // 18. Ejecutar el hook después de confirmar los cambios.
        do_action(
            'rcu_core_assignment_created',
            $assignment_id,
            $ticket_id,
            $staff_user_id
        );

        return $assignment_id;
    }
    /**Permite que un técnico se autoasigne un Item pendiente de su propia categoría, siempre que no tenga staff asignado.*/
    public static function self_assign($ticket_id, $notes = '') {
        global $wpdb;
        $ticket_id = absint($ticket_id);
        $current_user_id = get_current_user_id();
        // Comprobar autenticación.
        if (!$current_user_id) {
            return new WP_Error('rcu_not_logged_in', 'Debes iniciar sesión para asignarte un Item.');
        }
        // Comprobar que el usuario sea un técnico permitido.
        if (!self::is_staff($current_user_id)) {
            return new WP_Error('rcu_invalid_staff', 'No tienes un rol de técnico permitido.');
        }
        // Comprobar que el Item exista.
        $valid_ticket = self::validate_ticket($ticket_id);
        if (is_wp_error($valid_ticket)) {
            return $valid_ticket;
        }
        // Comprobar la categoría asignada al técnico.
        $assigned_category = absint(
            get_user_meta($current_user_id, 'assigned_category', true)
        );
        if (!$assigned_category) {
            return new WP_Error('rcu_no_category', 'No tienes un área asignada.');
        }
        $item_terms = wp_get_post_terms($ticket_id, 'ticket_categories', array('fields' => 'ids'));
        if (is_wp_error($item_terms)) {
            return new WP_Error('rcu_category_error', 'No se pudieron verificar las categorías del Item.');
        }
        $item_terms = array_map('intval', $item_terms);
        if (!in_array($assigned_category, $item_terms, true)) {
            return new WP_Error('rcu_category_forbidden', 'El Item no pertenece a tu área.');
        }
        // La autoasignación solo está permitida para Items pendientes.
        if (self::get_ticket_status($ticket_id) !== 'pending') {
            return new WP_Error('rcu_invalid_status', 'Solo puedes autoasignarte Items pendientes.');
        }
        // El sistema antiguo no debe tener ya un técnico asignado.
        $legacy_staff = get_field('assigned_staff', $ticket_id, false);
        if (!empty($legacy_staff)) {
            return new WP_Error('rcu_already_assigned', 'Este Item ya tiene un técnico asignado.');
        }
        // Obtener y validar la orden asociada al Item.
        $order_id = (int) get_field('order_id', $ticket_id, false);
        if ($order_id <= 0 || get_post_type($order_id) !== 'ticket_order') {
            return new WP_Error('rcu_order_not_found', 'No se encontró una orden válida asociada al Item.');
        }
        $table = self::table();
        // Iniciar transacción.
        $transaction = self::begin_transaction();
        if (is_wp_error($transaction)) {
            return $transaction;
        }
        // Función local para revertir la transacción y limpiar cachés.
        $rollback = function($error) use ($wpdb, $ticket_id, $order_id) {
            $wpdb->query('ROLLBACK');
            clean_post_cache($ticket_id);
            clean_post_cache($order_id);
            return $error;
        };
        // Bloquear primero la orden.
        $locked_order = self::lock_order($order_id);
        if (is_wp_error($locked_order)) {
            return $rollback($locked_order);
        }
        // Bloquear después el Item.
        $locked = self::lock_ticket($ticket_id);
        if (is_wp_error($locked)) {
            return $rollback($locked);
        }
        // Limpiar la caché para revalidar los datos actuales del Item.
        clean_post_cache($ticket_id);
        // Revalidar la categoría dentro de la transacción.
        $assigned_category = absint(
            get_user_meta($current_user_id, 'assigned_category', true)
        );
        
        $item_terms = wp_get_post_terms(
            $ticket_id,
            'ticket_categories',
            array('fields' => 'ids')
        );
        
        if (is_wp_error($item_terms)) {
            return $rollback(
                new WP_Error(
                    'rcu_category_error',
                    'No se pudieron verificar las categorías del Item.'
                )
            );
        }
        
        $item_terms = array_map('intval', $item_terms);
        
        if (
            !$assigned_category ||
            !in_array($assigned_category, $item_terms, true)
        ) {
            return $rollback(
                new WP_Error(
                    'rcu_category_forbidden',
                    'El Item ya no pertenece a tu área.'
                )
            );
        }
        // Verificar que el Item siga perteneciendo a la misma orden.
        $current_order_id = (int) get_field('order_id', $ticket_id, false);
        if ($current_order_id !== $order_id) {
            return $rollback(
                new WP_Error('rcu_order_changed', 'La orden asociada al Item cambió durante la operación.')
            );
        }
        // Revalidar el estado dentro del bloqueo.
        if (self::get_ticket_status($ticket_id) !== 'pending') {
            return $rollback(
                new WP_Error('rcu_invalid_status', 'El Item ya no está pendiente.')
            );
        }
        // Revalidar el campo antiguo dentro del bloqueo.
        $legacy_staff = get_field('assigned_staff', $ticket_id, false);
        if (!empty($legacy_staff)) {
            return $rollback(
                new WP_Error('rcu_already_assigned', 'Este Item ya fue asignado a otro técnico.')
            );
        }
        // Evitar duplicados en RCU Core.
        $existing = $wpdb->get_var(
            $wpdb->prepare(
                "SELECT id
                 FROM {$table}
                 WHERE ticket_id = %d
                   AND staff_user_id = %d
                   AND assignment_status IN ('active', 'accepted')
                 LIMIT 1
                 FOR UPDATE",
                $ticket_id,
                $current_user_id
            )
        );
        
        if ($wpdb->last_error !== '') {
            return $rollback(
                new WP_Error(
                    'rcu_assignment_query_error',
                    'No se pudo comprobar si el técnico ya tiene una asignación activa.'
                )
            );
        }

        if ($existing) {
            return $rollback(
                new WP_Error('rcu_duplicate_assignment', 'Ya tienes una asignación activa para este Item.')
            );
        }
        $now = current_time('mysql');
        // Crear el registro de asignación.
        $inserted = $wpdb->insert(
            $table,
            array(
                'ticket_id' => $ticket_id,
                'staff_user_id' => $current_user_id,
                'assigned_by' => $current_user_id,
                'assignment_status' => 'active',
                'assigned_at' => $now,
                'created_at' => $now,
                'notes' => sanitize_textarea_field($notes),
            ),
            array('%d', '%d', '%d', '%s', '%s', '%s', '%s')
        );
        if ($inserted !== 1) {
            return $rollback(
                new WP_Error(
                    'rcu_assignment_insert_error',
                    'No se pudo crear la asignación.'
                )
            );
        }
        $assignment_id = (int) $wpdb->insert_id;
        // Actualizar los campos antiguos para mantener compatibilidad.
        update_field('assigned_staff', $current_user_id, $ticket_id);
        update_field('assigned_at', $now, $ticket_id);
        update_field('status', 'assigned', $ticket_id);
        // Verificar los valores sin formato de presentación ACF.
        $saved_staff = get_field('assigned_staff', $ticket_id, false);
        $saved_date = get_field('assigned_at', $ticket_id, false);
        $saved_status = get_field('status', $ticket_id, false);
        $data_saved = ((int) $saved_staff === $current_user_id && (string) $saved_date === (string) $now && $saved_status === 'assigned');
        if (!$data_saved) {
            return $rollback(
                new WP_Error(
                    'rcu_legacy_sync_error',
                    'No se pudieron sincronizar los campos antiguos del Item.'
                )
            );
        }
        // Verificar que la función de recálculo esté disponible.
        if (!function_exists('ticketera_recalculate_order_status')) {
            return $rollback(
                new WP_Error(
                    'rcu_order_recalculation_unavailable',
                    'No está disponible la función para actualizar el estado de la orden.'
                )
            );
        }
        // Ejecutar el recálculo del estado de la orden.
        $order_result = ticketera_recalculate_order_status($order_id);
        // Comprobar que el recálculo no haya detectado errores
        // y que el estado esperado se haya guardado correctamente.
        if (
            !is_array($order_result) ||
            !empty($order_result['error']) ||
            !isset($order_result['expected_status']) ||
            !isset($order_result['new_status']) ||
            $order_result['new_status'] !== $order_result['expected_status']
        ) {
            return $rollback(
                new WP_Error(
                    'rcu_order_recalculation_error',
                    'No se pudo actualizar correctamente el estado de la orden.'
                )
            );
        }
        // Registrar el evento.
        $event = self::record_event(
            $ticket_id,
            'assignment_added',
            null,
            'active',
            array(
                'assignment_id' => $assignment_id,
                'staff_user_id' => $current_user_id,
                'self_assignment' => true,
            )
        );
        if (is_wp_error($event)) {
            return $rollback($event);
        }
        // Confirmar la transacción.
        $committed = self::commit_transaction();
        if (is_wp_error($committed)) {
            clean_post_cache($ticket_id);
            clean_post_cache($order_id);
            return $committed;
        }
        // Limpiar cachés después de confirmar los cambios.
        clean_post_cache($ticket_id);
        clean_post_cache($order_id);
        // Notificar que se creó la asignación.
        do_action(
            'rcu_core_assignment_created',
            $assignment_id,
            $ticket_id,
            $current_user_id
        );
        return $assignment_id;
    }
    /**El técnico acepta su propia asignación.*/
    public static function accept($assignment_id) {
        return self::change_own_assignment_status(
            $assignment_id,
            'active',
            'accepted',
            'assignment_accepted'
        );
    }
    /**Finaliza en lote las asignaciones activas/aceptadas de un Item terminal.
     * IMPORTANTE: debe invocarse dentro de la transacción que controla el cambio del estado global del Item. Este método no inicia, confirma ni revierte transacciones; el llamador es responsable de hacerlo.
     * Matriz aplicada:
     * - Item closed: active -> removed; accepted -> completed.
     * - Item cancelled: active/accepted -> removed.
     * - completed/removed: no se modifican. @return array|WP_Error Cambios realizados o error.*/
    public static function finalize_for_terminal_ticket($ticket_id, $terminal_status) {
        global $wpdb;

        $ticket_id = absint($ticket_id);
        $terminal_status = sanitize_key($terminal_status);

        if (!in_array($terminal_status, array('closed', 'cancelled'), true)) {
            return new WP_Error(
                'rcu_invalid_terminal_status',
                'El estado indicado no es terminal.'
            );
        }

        $valid_ticket = self::validate_ticket($ticket_id);
        if (is_wp_error($valid_ticket)) {
            return $valid_ticket;
        }

        // Reafirmar el bloqueo del Item dentro de la transacción del llamador.
        $locked = self::lock_ticket($ticket_id);
        if (is_wp_error($locked)) {
            return $locked;
        }

        if (self::get_ticket_status($ticket_id) !== $terminal_status) {
            return new WP_Error(
                'rcu_ticket_not_terminal',
                'El Item no tiene guardado el estado terminal esperado.'
            );
        }

        $table = self::table();
        $assignments = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT id, ticket_id, staff_user_id, assignment_status
                 FROM {$table}
                 WHERE ticket_id = %d
                   AND assignment_status IN ('active', 'accepted')
                 ORDER BY id ASC
                 FOR UPDATE",
                $ticket_id
            )
        );

        if ($assignments === null || $wpdb->last_error !== '') {
            return new WP_Error(
                'rcu_assignment_query_failed',
                'No se pudieron consultar las asignaciones del Item.'
            );
        }

        $now = current_time('mysql');
        $changes = array();

        foreach ($assignments as $assignment) {
            $from_status = (string) $assignment->assignment_status;
            $to_status = 'removed';
            $reason = '';
            $event_type = 'assignment_removed';

            if ($terminal_status === 'closed' && $from_status === 'accepted') {
                $to_status = 'completed';
                $event_type = 'assignment_completed';
            } elseif ($terminal_status === 'closed' && $from_status === 'active') {
                $reason = 'Item cerrado antes de que el técnico aceptara la asignación';
            } elseif ($terminal_status === 'cancelled') {
                $reason = 'Item cancelado';
            }

            $data = array(
                'assignment_status' => $to_status,
                'updated_at' => $now,
                'ended_at' => $now,
            );
            $formats = array('%s', '%s', '%s');

            if ($reason !== '') {
                $data['end_reason'] = $reason;
                $formats[] = '%s';
            }

            $updated = $wpdb->update(
                $table,
                $data,
                array(
                    'id' => (int) $assignment->id,
                    'assignment_status' => $from_status,
                ),
                $formats,
                array('%d', '%s')
            );

            if ($updated !== 1) {
                return new WP_Error(
                    'rcu_assignment_finalize_failed',
                    'No se pudo finalizar la asignación #' . (int) $assignment->id . '.'
                );
            }

            $event_payload = array(
                'assignment_id' => (int) $assignment->id,
                'staff_user_id' => (int) $assignment->staff_user_id,
                'reason' => $reason,
                'terminal_item_status' => $terminal_status,
                'automatic_terminal_finalization' => true,
            );

            $event = self::record_event(
                $ticket_id,
                $event_type,
                $from_status,
                $to_status,
                $event_payload
            );

            if (is_wp_error($event)) {
                return $event;
            }

            $changes[] = array(
                'assignment_id' => (int) $assignment->id,
                'staff_user_id' => (int) $assignment->staff_user_id,
                'from_status' => $from_status,
                'to_status' => $to_status,
                'event_id' => (int) $event,
            );
        }

        return $changes;
    }
    /**El técnico finaliza su propia participación. No modifica el estado global del ticket.*/
    public static function complete($assignment_id) {
        return self::change_own_assignment_status(
            $assignment_id,
            'accepted',
            'completed',
            'assignment_completed'
        );
    }
    /**El técnico retira su asignación si todavía no la aceptó.*/
    public static function withdraw_own($assignment_id) {
        return self::change_own_assignment_status(
            $assignment_id,
            'active',
            'removed',
            'assignment_removed'
        );
    }
    /**Cambia el estado de una asignación propia.*/
    private static function change_own_assignment_status($assignment_id, $expected_status, $new_status, $event_type) {
        $assignment_id = absint($assignment_id);
        $user_id = get_current_user_id();
        if (!$user_id) {
            return new WP_Error('rcu_not_logged_in', 'Debes iniciar sesión.');
        }
        return self::update_status(
            $assignment_id,
            $expected_status,
            $new_status,
            $event_type,
            '',
            $user_id
        );
    }
    /**Retira una asignación mediante una acción administrativa. Puede retirar asignaciones activas o aceptadas.*/
    public static function remove($assignment_id, $reason = '') {
        if (!self::can_manage()) {
            return new WP_Error('rcu_forbidden', 'No tienes permisos para retirar técnicos.');
        }
        return self::update_status(
            absint($assignment_id),
            array('active', 'accepted'),
            'removed',
            'assignment_removed',
            $reason,
            null
        );
    }
    /**
     * Actualiza el estado de una asignación de forma transaccional.
     *
     * Orden de bloqueo:
     * 1. Orden.
     * 2. Item.
     * 3. Asignación.
     *
     * Vuelve a leer y validar los datos después de adquirir los bloqueos
     * para evitar trabajar con información desactualizada.
     */
    private static function update_status(
        $assignment_id,
        $expected_status,
        $new_status,
        $event_type,
        $reason = '',
        $required_staff_user_id = null
    ) {
        global $wpdb;

        $table = self::table();
        $assignment_id = absint($assignment_id);

        // 1. Validar el identificador.
        if (!$assignment_id) {
            return new WP_Error(
                'rcu_assignment_not_found',
                'El identificador de la asignación no es válido.'
            );
        }

        // 2. Obtener inicialmente el ticket asociado.
        // Esta lectura solo permite identificar los registros que debemos bloquear.
        $initial_assignment = $wpdb->get_row(
            $wpdb->prepare(
                "SELECT id, ticket_id
                FROM {$table}
                WHERE id = %d",
                $assignment_id
            )
        );

        if ($wpdb->last_error !== '') {
            return new WP_Error(
                'rcu_assignment_query_error',
                'No se pudo consultar la asignación en la base de datos.'
            );
        }
        
        if (!$initial_assignment) {
            return new WP_Error(
                'rcu_assignment_not_found',
                'No se encontró la asignación.'
            );
        }

        $ticket_id = absint($initial_assignment->ticket_id);

        if (!$ticket_id) {
            return new WP_Error(
                'rcu_invalid_ticket',
                'La asignación no tiene un Item válido asociado.'
            );
        }

        // 3. Obtener la orden asociada al Item.
        $order_id = function_exists('get_field')
            ? absint(get_field('order_id', $ticket_id, false))
            : absint(get_post_meta($ticket_id, 'order_id', true));

        if (!$order_id || get_post_type($order_id) !== 'ticket_order') {
            return new WP_Error(
                'rcu_invalid_order',
                'El Item no tiene una orden válida asociada.'
            );
        }
        // 4. Iniciar transacción.
        $transaction = self::begin_transaction();

        if (is_wp_error($transaction)) {
            return $transaction;
        }
        // Función local para revertir la transacción.
        $rollback = function ($error) use ($wpdb, $ticket_id, $order_id) {
            $wpdb->query('ROLLBACK');
            clean_post_cache($ticket_id);
            clean_post_cache($order_id);
            return $error;
        };
        // 5. Bloquear primero la orden.
        $locked_order = self::lock_order($order_id);
        if (is_wp_error($locked_order)) {
            return $rollback($locked_order);
        }

        // 6. Bloquear después el Item.
        $locked_ticket = self::lock_ticket($ticket_id);

        if (is_wp_error($locked_ticket)) {
            return $rollback($locked_ticket);
        }

        // 7. Limpiar caché para consultar los datos actuales.
        clean_post_cache($ticket_id);
        clean_post_cache($order_id);

        // 8. Comprobar que el Item continúa perteneciendo a la misma orden.
        $current_order_id = function_exists('get_field')
            ? absint(get_field('order_id', $ticket_id, false))
            : absint(get_post_meta($ticket_id, 'order_id', true));

        if ($current_order_id !== $order_id) {
            return $rollback(
                new WP_Error(
                    'rcu_order_changed',
                    'La orden asociada al Item cambió durante la operación.'
                )
            );
        }

        // 9. Comprobar que el Item no esté cerrado ni cancelado.
        $ticket_status = self::get_ticket_status($ticket_id);

        if (in_array($ticket_status, array('closed', 'cancelled'), true)) {
            return $rollback(
                new WP_Error(
                    'rcu_ticket_terminal',
                    'No se pueden modificar asignaciones de un Item cerrado o cancelado.'
                )
            );
        }

        // 10. Bloquear finalmente la asignación y volver a leerla.
        $assignment = $wpdb->get_row(
            $wpdb->prepare(
                "SELECT *
                FROM {$table}
                WHERE id = %d
                FOR UPDATE",
                $assignment_id
            )
        );
        
        if ($wpdb->last_error !== '') {
            return $rollback(
                new WP_Error(
                    'rcu_assignment_lock_error',
                    'No se pudo bloquear la asignación en la base de datos.'
                )
            );
        }

        if (!$assignment) {
            return $rollback(
                new WP_Error(
                    'rcu_assignment_not_found',
                    'No se encontró la asignación.'
                )
            );
        }

        // 11. Verificar que la asignación siga perteneciendo al mismo Item.
        if ((int) $assignment->ticket_id !== $ticket_id) {
            return $rollback(
                new WP_Error(
                    'rcu_assignment_changed',
                    'La asignación cambió de Item durante la operación.'
                )
            );
        }

        // 12. Comprobar nuevamente la identidad del técnico.
        if (
            $required_staff_user_id !== null &&
            (int) $assignment->staff_user_id !== (int) $required_staff_user_id
        ) {
            return $rollback(
                new WP_Error(
                    'rcu_assignment_forbidden',
                    'Solamente el técnico asignado puede realizar esta operación.'
                )
            );
        }

        // 13. Validar la transición de estado.
        $allowed_statuses = (array) $expected_status;

        if (!in_array(
            $assignment->assignment_status,
            $allowed_statuses,
            true
        )) {
            return $rollback(
                new WP_Error(
                    'rcu_invalid_assignment_transition',
                    'La asignación no se encuentra en un estado que permita esta operación.'
                )
            );
        }

        // 14. Preparar los datos de actualización.
        $now = current_time('mysql');

        $data = array(
            'assignment_status' => $new_status,
            'updated_at' => $now,
        );

        $formats = array('%s', '%s');

        // Registrar la fecha de aceptación.
        if ($new_status === 'accepted') {
            $data['accepted_at'] = $now;
            $formats[] = '%s';
        }

        // Registrar el fin de la participación.
        if (in_array($new_status, array('completed', 'removed'), true)) {
            $data['ended_at'] = $now;
            $formats[] = '%s';
        }

        // Registrar el motivo cuando corresponda.
        if ($reason !== '') {
            $data['end_reason'] = sanitize_textarea_field($reason);
            $formats[] = '%s';
        }

        // 15. Actualizar la asignación.
        $updated = $wpdb->update(
            $table,
            $data,
            array(
                'id' => (int) $assignment->id,
            ),
            $formats,
            array('%d')
        );

        if ($updated !== 1) {
            return $rollback(
                new WP_Error(
                    'rcu_assignment_update_error',
                    'No se pudo actualizar la asignación.'
                )
            );
        }

        // 16. Registrar el evento en el historial.
        $event = self::record_event(
            (int) $assignment->ticket_id,
            $event_type,
            $assignment->assignment_status,
            $new_status,
            array(
                'assignment_id' => (int) $assignment->id,
                'staff_user_id' => (int) $assignment->staff_user_id,
                'reason' => sanitize_textarea_field($reason),
            )
        );

        if (is_wp_error($event)) {
            return $rollback($event);
        }

        // 17. Confirmar la transacción.
        $committed = self::commit_transaction();
        if (is_wp_error($committed)) {
            return $committed;
        }

        // 18. Ejecutar el hook después de confirmar los cambios.
        do_action(
            'rcu_core_assignment_status_changed',
            (int) $assignment->id,
            $assignment->assignment_status,
            $new_status
        );

        return true;
    }
    /**Obtiene todas las asignaciones de un ticket. Incluye asignaciones históricas.
     * IMPORTANTE: La capa REST debe comprobar que el usuario tenga permiso para consultar el ticket antes de llamar a este método.*/
    public static function get_for_ticket($ticket_id) {
        global $wpdb;
        $ticket_id = absint($ticket_id);
        $valid_ticket = self::validate_ticket($ticket_id);
        if (is_wp_error($valid_ticket)) {
            return $valid_ticket;
        }
        $table = self::table();
        return $wpdb->get_results(
            $wpdb->prepare(
                "SELECT a.*, u.display_name AS staff_name
                 FROM {$table} a
                 LEFT JOIN {$wpdb->users} u
                    ON u.ID = a.staff_user_id
                 WHERE a.ticket_id = %d
                 ORDER BY a.assigned_at DESC, a.id DESC",
                $ticket_id
            )
        );
    }
}