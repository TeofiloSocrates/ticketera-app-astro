<?php

if (!defined('ABSPATH')) {
    exit;
}

class RCU_Core_DB {

    /**
     * Devuelve el nombre de una tabla con el prefijo de WordPress.
     */
    public static function table($name) {
        global $wpdb;

        return $wpdb->prefix . 'rcu_' . $name;
    }

    /**
     * Instala o actualiza las tablas del plugin.
     */
    public static function install() {
        global $wpdb;

        require_once ABSPATH . 'wp-admin/includes/upgrade.php';

        $charset_collate = $wpdb->get_charset_collate();

        $tables = array();

        /*
         * 1. Asignaciones de técnicos.
         * Un ticket puede tener varios técnicos simultáneamente.
         */
        $tables[] = "CREATE TABLE " . self::table('assignments') . " (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            ticket_id bigint(20) unsigned NOT NULL,
            staff_user_id bigint(20) unsigned NOT NULL,
            assigned_by bigint(20) unsigned NOT NULL,
            assignment_status varchar(20) NOT NULL DEFAULT 'active',
            assigned_at datetime NOT NULL,
            accepted_at datetime NULL,
            ended_at datetime NULL,
            notes text NULL,
            end_reason varchar(255) NULL,
            created_at datetime NOT NULL,
            updated_at datetime NULL,
            PRIMARY KEY  (id),
            KEY ticket_id (ticket_id),
            KEY staff_user_id (staff_user_id),
            KEY assigned_by (assigned_by),
            KEY assignment_status (assignment_status),
            KEY ticket_status (ticket_id,assignment_status),
            KEY staff_status (staff_user_id,assignment_status),
            KEY assigned_at (assigned_at)
        ) $charset_collate;";

        /*
         * 2. Observaciones, problemas y soluciones.
         */
        $tables[] = "CREATE TABLE " . self::table('ticket_updates') . " (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            ticket_id bigint(20) unsigned NOT NULL,
            author_user_id bigint(20) unsigned NOT NULL,
            update_type varchar(30) NOT NULL,
            message longtext NOT NULL,
            is_visible_to_customer tinyint(1) NOT NULL DEFAULT 1,
            created_at datetime NOT NULL,
            updated_at datetime NULL,
            PRIMARY KEY  (id),
            KEY ticket_id (ticket_id),
            KEY author_user_id (author_user_id),
            KEY update_type (update_type),
            KEY ticket_created (ticket_id,created_at),
            KEY ticket_type_created (ticket_id,update_type,created_at)
        ) $charset_collate;";

        /*
         * 3. Relación de archivos adjuntos con órdenes y tickets.
         * Los archivos físicos permanecen en la biblioteca de medios.
         */
        $tables[] = "CREATE TABLE " . self::table('ticket_attachments') . " (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            order_id bigint(20) unsigned NOT NULL,
            ticket_id bigint(20) unsigned NULL,
            update_id bigint(20) unsigned NULL,
            attachment_id bigint(20) unsigned NOT NULL,
            file_type varchar(30) NOT NULL,
            uploaded_by bigint(20) unsigned NOT NULL,
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            KEY order_id (order_id),
            KEY ticket_id (ticket_id),
            KEY update_id (update_id),
            KEY attachment_id (attachment_id),
            KEY file_type (file_type),
            KEY ticket_type (ticket_id,file_type)
        ) $charset_collate;";

        /*
         * 4. Historial de eventos.
         * Los eventos se registrarán de forma acumulativa.
         */
        $tables[] = "CREATE TABLE " . self::table('ticket_events') . " (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            ticket_id bigint(20) unsigned NOT NULL,
            event_type varchar(50) NOT NULL,
            from_status varchar(30) NULL,
            to_status varchar(30) NULL,
            actor_user_id bigint(20) unsigned NULL,
            payload longtext NULL,
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            KEY ticket_id (ticket_id),
            KEY event_type (event_type),
            KEY actor_user_id (actor_user_id),
            KEY ticket_created (ticket_id,created_at),
            KEY ticket_event (ticket_id,event_type)
        ) $charset_collate;";

        /*
         * 5. Solicitudes de cancelación.
         * La ejecución se programará para una hora después.
         */
        $tables[] = "CREATE TABLE " . self::table('cancellation_requests') . " (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            ticket_id bigint(20) unsigned NOT NULL,
            requested_by bigint(20) unsigned NOT NULL,
            reason text NOT NULL,
            request_status varchar(20) NOT NULL DEFAULT 'pending',
            requested_at datetime NOT NULL,
            scheduled_cancel_at datetime NOT NULL,
            cancelled_at datetime NULL,
            withdrawn_at datetime NULL,
            processed_by bigint(20) unsigned NULL,
            processing_error text NULL,
            created_at datetime NOT NULL,
            updated_at datetime NULL,
            PRIMARY KEY  (id),
            KEY ticket_id (ticket_id),
            KEY requested_by (requested_by),
            KEY request_status (request_status),
            KEY scheduled_cancel_at (scheduled_cancel_at),
            KEY status_scheduled (request_status,scheduled_cancel_at),
            KEY ticket_status (ticket_id,request_status)
        ) $charset_collate;";

        /*
         * 6. Registro de notificaciones.
         */
        $tables[] = "CREATE TABLE " . self::table('notification_log') . " (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            order_id bigint(20) unsigned NOT NULL,
            ticket_id bigint(20) unsigned NULL,
            recipient_user_id bigint(20) unsigned NULL,
            recipient_email varchar(190) NOT NULL,
            channel varchar(20) NOT NULL DEFAULT 'email',
            template varchar(100) NOT NULL,
            send_status varchar(20) NOT NULL DEFAULT 'pending',
            provider_message_id varchar(190) NULL,
            error_message text NULL,
            attempts int(10) unsigned NOT NULL DEFAULT 0,
            sent_at datetime NULL,
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            KEY order_id (order_id),
            KEY ticket_id (ticket_id),
            KEY recipient_user_id (recipient_user_id),
            KEY send_status (send_status),
            KEY ticket_created (ticket_id,created_at),
            KEY status_created (send_status,created_at)
        ) $charset_collate;";

        /*
         * 7. Datos ficticios para pruebas de DNI.
         * No almacena información institucional real.
         */
        $tables[] = "CREATE TABLE " . self::table('dni_test') . " (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            dni char(8) NOT NULL,
            first_name varchar(150) NOT NULL,
            last_name varchar(200) NOT NULL,
            email varchar(190) NULL,
            phone varchar(40) NULL,
            job_title varchar(150) NULL,
            user_function varchar(150) NULL,
            school varchar(190) NULL,
            office varchar(190) NULL,
            dependency varchar(190) NULL,
            created_at datetime NOT NULL,
            updated_at datetime NULL,
            PRIMARY KEY  (id),
            UNIQUE KEY dni (dni)
        ) $charset_collate;";

        /*
         * 9. Desafíos OTP para verificación de titulares.
         * El código nunca se almacena en texto plano.
         */
        $tables[] = "CREATE TABLE " . self::table('otp_challenges') . " (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            dni char(8) NOT NULL,
            purpose varchar(20) NOT NULL,
            code_hash char(64) NOT NULL,
            expires_at datetime NOT NULL,
            attempts smallint(5) unsigned NOT NULL DEFAULT 0,
            max_attempts smallint(5) unsigned NOT NULL DEFAULT 5,
            consumed_at datetime NULL,
            request_ip_hash char(64) NOT NULL,
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            KEY dni_purpose_created (dni,purpose,created_at),
            KEY ip_created (request_ip_hash,created_at),
            KEY expires_at (expires_at)
        ) $charset_collate;";

        /*
         * 10. Sesiones OTP de clientes, separadas del JWT de WordPress.
         * Solo se almacena el hash del token de sesión.
         */
        $tables[] = "CREATE TABLE " . self::table('customer_sessions') . " (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            dni char(8) NOT NULL,
            token_hash char(64) NOT NULL,
            scope varchar(20) NOT NULL,
            expires_at datetime NOT NULL,
            revoked_at datetime NULL,
            last_used_at datetime NULL,
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            UNIQUE KEY token_hash (token_hash),
            KEY dni_scope (dni,scope),
            KEY expires_at (expires_at)
        ) $charset_collate;";

        /*
         * 8. Categorías asignadas a técnicos.
         */
        $tables[] = "CREATE TABLE " . self::table('staff_categories') . " (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            staff_user_id bigint(20) unsigned NOT NULL,
            category_term_id bigint(20) unsigned NOT NULL,
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            UNIQUE KEY staff_category (staff_user_id,category_term_id),
            KEY staff_user_id (staff_user_id),
            KEY category_term_id (category_term_id)
        ) $charset_collate;";

        foreach ($tables as $sql) {
            dbDelta($sql);
        }

        /*
         * Verificar que las diez tablas existan.
         */
        $required_tables = array(
            'assignments',
            'ticket_updates',
            'ticket_attachments',
            'ticket_events',
            'cancellation_requests',
            'notification_log',
            'dni_test',
            'staff_categories',
            'otp_challenges',
            'customer_sessions'
        );

        $missing_tables = array();

        foreach ($required_tables as $name) {
            $table_name = self::table($name);
            $found = $wpdb->get_var(
                $wpdb->prepare(
                    'SHOW TABLES LIKE %s',
                    $wpdb->esc_like($table_name)
                )
            );

            if ($found !== $table_name) {
                $missing_tables[] = $table_name;
            }
        }

        if (!empty($missing_tables)) {
            return new WP_Error(
                'rcu_core_install_failed',
                'No se pudieron verificar estas tablas: ' .
                implode(', ', $missing_tables)
            );
        }

        update_option('rcu_core_db_version', RCU_CORE_VERSION);

        return true;
    }

    /**
     * Comprueba qué tablas del plugin existen.
     */
    public static function get_table_status() {
        global $wpdb;

        $names = array(
            'assignments',
            'ticket_updates',
            'ticket_attachments',
            'ticket_events',
            'cancellation_requests',
            'notification_log',
            'dni_test',
            'staff_categories',
            'otp_challenges',
            'customer_sessions'
        );

        $status = array();

        foreach ($names as $name) {
            $table_name = self::table($name);

            $found = $wpdb->get_var(
                $wpdb->prepare(
                    'SHOW TABLES LIKE %s',
                    $wpdb->esc_like($table_name)
                )
            );

            $status[$table_name] = ($found === $table_name);
        }

        return $status;
    }
}