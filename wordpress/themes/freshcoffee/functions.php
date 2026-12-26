<?php
add_theme_support('post-thumbnails');
add_filter('acf/settings/rest_api_format', function() {
	return "standard";
});
//Filtro de servicios
add_filter('rest_ticket_services_query', function ($args, $request) {
    if (!empty($request['ticket_category_slug'])) {
        $slugs = explode(',', sanitize_text_field($request['ticket_category_slug']));
        $term_ids = [];
        foreach ($slugs as $slug) {
            $term = get_term_by('slug', $slug, 'ticket_categories');
            if ($term) {
                $term_ids[] = $term->term_id;
            }
        }
        if (!empty($term_ids)) {
            $args['tax_query'] = [
                [
                    'taxonomy' => 'ticket_categories',
                    'field'    => 'term_id',
                    'terms'    => $term_ids,
                ]
            ];
        }
    }
    return $args;
}, 10, 2);
//Cuerpo del pedido
function ticket_custom_fields() {
    //registro de la imagen
    register_rest_field(array('ticket_services'), 'featured_images', array('get_callback' => 'get_featured_image',));
    //registro del rol
    register_rest_field('user', 'role', array(
        'get_callback' => function() {
            $current_user = wp_get_current_user();
            return $current_user->roles[0];
        }
    ));
    //registro del rol staff
    register_rest_field( 'user', 'assigned_category', array(
        'get_callback' => function($user) {
            $category_id = get_user_meta($user['id'], 'assigned_category', true);
            return $category_id ? (int) $category_id : null;
        }
    ));
    //registro del servicio y categoria
    register_rest_field('ticket_services', 'ticket_category', array(
        'get_callback' => function($post) {
            $terms = wp_get_post_terms( $post['id'], 'ticket_categories');
            $taxonomy = array(
                'id' => array_shift( wp_list_pluck($terms, 'term_id') ),
                'name' => array_shift( wp_list_pluck($terms, 'name') ),
                'slug' => array_shift( wp_list_pluck($terms, 'slug') ),
            );
            return $taxonomy;
        }
    ));
}
add_action('rest_api_init', 'ticket_custom_fields');
//Campo del perfil de usuario para asignar la nueva categoria
add_action( 'show_user_profile', 'freshcoffee_assigned_category_field' );
add_action( 'edit_user_profile', 'freshcoffee_assigned_category_field' );
function freshcoffee_assigned_category_field($user) {
    $current = get_user_meta($user->ID, 'assigned_category', true);
    $terms = get_terms(array('taxonomy' => 'ticket_categories', 'hide_empty' => false));
    ?>
    <h3>Area del Personal</h3>
    <table class="form-table">
        <tr>
            <th><label for="assigned_category">Area</label></th>
            <td>
                <select name="assigned_category" id="assigned_category">
                    <option value="">-- Sin asignar --</option>
                    <?php foreach ($terms as $term): ?>
                        <option value="<?php echo esc_attr( $term->term_id ); ?>" <?php selected($current, $term->term_id); ?>>
                            <?php echo esc_html($term->name); ?>
                        </option>
                    <?php endforeach; ?>
            </td>
        </tr>
    </table>
    <?php
}
add_action( 'personal_options_update', 'freshcoffee_save_assigned_category' );
add_action( 'edit_user_profile_update', 'freshcoffee_save_assigned_category' );
function freshcoffee_save_assigned_category($user_id) {
    if (!current_user_can('edit_user', $user_id)) return;
    update_user_meta( $user_id, 'assigned_category', sanitize_text_field( $_POST['assigned_category']));
}
//Recuperar dimensiones de la imagen
function get_featured_image( $post ) {
  if ( !$post['featured_media'] ){
      return false;
  }
  //tamaño de la imagen
  $image_sizes = get_intermediate_image_sizes(); 
  $images = array();
  //buscar tamaño
  foreach ($image_sizes as $size) {
      if($size === "2048x2048") continue;
      $image = wp_get_attachment_image_src($post['featured_media'], $size);
      if ($image) {
          $images[$size == '1536x1536' ? 'full' : $size] = array(
              'url' => $image[0],
              'width' => $image[1],
              'height' => $image[2]
          );
      }
  }
  return $images;
}
//Custom endpoints
add_action( 'rest_api_init', 'ticketera_custom_routes' );
//ruta del ticket
function ticketera_custom_routes() {
    $namespace = 'ticketera/v1/api';
    //Filtrar órdenes por estado
    register_rest_route($namespace, '/filter-orders', array(
        'methods' => 'GET',
        'callback' =>'get_orders_by_status',
        'permission_callback' => function () {
            $user_id = get_current_user_id();
            if (!$user_id) {
                return new WP_Error('rest_not_logged_in', 'Debes iniciar sesión para consultar las órdenes.', array('status' => 401));
            }
            $user = get_userdata($user_id);
            if (!$user) {
                return new WP_Error('rest_user_invalid', 'No se pudo validar el usuario.', array('status' => 401));
            }
            $allowed_roles = array('administrator', 'freshcoffee_staff');
            if (!array_intersect($allowed_roles, (array) $user->roles)) {
                return new WP_Error('rest_forbidden', 'No tienes permiso para consultar las órdenes.', array('status' => 403));
            }
            return true;
        },
        'args' => array(
            'status' => array('sanitize_callback' => 'sanitize_text_field'),
            'per_page' => array('default' => 100, 'sanitize_callback' => 'absint')
        )
    ));
}
//Endpoints para las rutas de los ítems
add_action('rest_api_init', 'ticketera_order_items_routes');
function ticketera_order_items_routes() {
    $namespace = 'ticketera/v1/api';
    // Subida privada de imágenes de clientes verificados mediante OTP.
    register_rest_route('ticketera/v2', '/customer/upload-image', array(
        'methods' => WP_REST_Server::CREATABLE,
        'callback' => 'ticketera_customer_upload_image',
        'permission_callback' => 'ticketera_customer_upload_image_permission',
    ));
    // Consulta de órdenes del cliente autenticado mediante OTP.
    register_rest_route('ticketera/v2', '/customer/orders', array(
        'methods' => WP_REST_Server::READABLE,
        'callback' => 'ticketera_customer_get_orders',
        'permission_callback' => 'ticketera_customer_tracking_permission',
    ));
    register_rest_route('ticketera/v2', '/customer/orders/(?P<order_id>\d+)/items/(?P<item_id>\d+)/images/(?P<image_id>\d+)', array(
        'methods' => WP_REST_Server::READABLE,
        'callback' => 'ticketera_customer_get_private_image',
        'permission_callback' => 'ticketera_customer_tracking_permission',
        'args' => array(
            'order_id' => array(
                'required' => true,
                'validate_callback' => function ($value) {
                    return absint($value) > 0;
                },
            ),
            'item_id' => array(
                'required' => true,
                'validate_callback' => function ($value) {
                    return absint($value) > 0;
                },
            ),
            'image_id' => array(
                'required' => true,
                'validate_callback' => function ($value) {
                    return absint($value) > 0;
                },
            ),
        ),
    ));
    //ruta 1 - Crear order con items
    register_rest_route($namespace, '/create-order-with-items', array(
        'methods' => WP_REST_Server::CREATABLE,
        'callback' => 'create_order_with_items',
        'permission_callback' => 'ticketera_customer_order_permission',
    ));
    //ruta 2 Items del staff según estado y área
    register_rest_route($namespace, '/my-order-items', array(
        'methods' => 'GET',
        'callback' => 'get_my_order_items',
        'permission_callback' => function() {
            //Verificar que exista una sesión autenticada
            if (!is_user_logged_in()) {
                return new WP_Error('rest_not_logged_in', 'Debes iniciar sesión para consultar los ítems.', array('status' => 401));
            }
            //Obtener y validar el usuario actual
            $user = wp_get_current_user();
            if (!$user || !$user->exists()) {
                return new WP_Error('rest_user_invalid', 'No se puede validar el ususario.', array('status' => 401));
            }
            //Permitir únicamente administradores y personal de RCU
            $allowed_roles = array('administrator', 'freshcoffee_staff');
            if (!array_intersect($allowed_roles, (array) $user->roles)) {
                return new WP_Error('rest_forbidden', 'No tienes permiso para consultar los ítems.', array('status' => 403));
            }
            return true;
        }
    ));
    //ruta 3 Actualizar estado del item
    register_rest_route($namespace, '/order-items/(?P<id>\d+)/status', array(
        'methods' => 'PUT',
        'callback' => 'update_order_item_status',
        'permission_callback' => function() {
            //Verificar autentificación
            if (!is_user_logged_in()) {
                return new WP_Error('rest_not_logged_in', 'Debes iniciar sesión para modificar el estado.', array('status' => 401));
            }
            //Obtener usuario actual
            $user = wp_get_current_user();
            if (!$user || !$user->exists()) {
                return new WP_Error('rest_user_invalid', 'No se pudo validar el usuario.', array('status' => 401));
            }
            //Roles autorizados
            $allowed_roles = array('administrator', 'freshcoffee_staff');
            if (!array_intersect($allowed_roles, (array) $user->roles)) {
                return new WP_Error('rest_forbidden', 'No tienes permiso para modificar el estado.', array('status' => 403));
            }
            return true;
        }
    ));
    // Cambiar prioridad: acceso exclusivo para administradores.
    register_rest_route($namespace, '/order-items/(?P<id>\d+)/priority', array(
        'methods' => 'PUT',
        'callback' => 'ticketera_update_item_priority',
        'permission_callback' => function() {
            if (!is_user_logged_in()) {
                return new WP_Error('rest_not_logged_in', 'Debes iniciar sesión.', array('status' => 401));
            }
            if (!current_user_can('manage_options')) {
                return new WP_Error('rest_forbidden', 'Solo un administrador puede modificar la prioridad.', array('status' => 403));
            }
            return true;
        },
        'args' => array(
            'priority' => array(
                'required' => true,
                'sanitize_callback' => 'sanitize_text_field',
                'validate_callback' => function($value) {
                    return in_array($value, array('Baja', 'Normal', 'Alta', 'Crítica'), true);
                },
            ),
        ),
    ));
    //ruta 4 Asignar item al staff actual
    register_rest_route($namespace, '/order-items/(?P<id>\d+)/assign', array(
        'methods' => 'POST',
        'callback' => 'assign_order_item',
        'permission_callback' => function() {
            if (!is_user_logged_in()) {
                return false;
            }
            $user = wp_get_current_user();
            return current_user_can('manage_options') || in_array('freshcoffee_staff', (array) $user->roles, true);
        }
    ));
    //ruta 5 Obtener el área del staff actual
    register_rest_route($namespace, '/my-staff-area', array(
        'methods' => 'GET',
        'callback' => 'get_my_staff_area',
        'permission_callback' => function() {
            if (!is_user_logged_in()) {
                return new WP_Error('rest_not_logged_in', 'Debes iniciar sesión para consultar tu área.', array('status' => 401));
            }
            $user = wp_get_current_user();
            if (!$user || !$user->exists()) {
                return new WP_Error('rest_user_invalid', 'No se pudo validar el ususario.', array('status' => 401));
            }
            if (!current_user_can('manage_options') && !in_array('freshcoffee_staff', (array) $user->roles, true)) {
                return new WP_Error('rest_forbidden', 'No tienes permiso para consultar esta área.', array('status' => 403));
            }
            return true;
        }
    ));
    //Ruta 6 Busqueda Global de Items para Staff
    register_rest_route($namespace, '/search-order-items', array(
        'methods' => 'GET',
        'callback' => 'search_order_items',
        'permission_callback' => function() {
            if (!is_user_logged_in()) {
                return new WP_Error('rest_not_logged_in', 'Debes iniciar sesión para buscar ítems.', array('status' => 401));
            }
            $user = wp_get_current_user();
            if (!$user || !$user->exists()) {
                return new WP_Error('rest_user_invalid', 'No se pudo validar al usuario.', array('status' => 401));
            }
            if (!current_user_can('manage_options') && !in_array('freshcoffee_staff', (array) $user->roles, true)) {
                return new WP_Error('rest_forbidden', 'No tienes permiso para buscar ítems.', array('status' => 403));
            }
            return true;
        },
        'args' => array(
            'id' => array(
                'required' => true,
                'sanitize_callback' => 'absint'
            )
        )
    ));
    //Ruta 7 Búsqueda global de órdenes para Admin
    register_rest_route($namespace, '/search-orders', array(
        'methods' => 'GET',
        'callback' => 'search_orders',
        'permission_callback' => function() {
            if (!is_user_logged_in()) {
                return new WP_Error('rest_not_logged_in', 'Debes iniciar sesión para buscar órdenes.', array('status' => 401));
            }
            $user = wp_get_current_user();
            if (!$user || !$user->exists()) {
                return new WP_Error('rest_user_invalid', 'No se pudo validar el usuario.', array('status' => 401));
            }
            if (!current_user_can('manage_options') && !in_array('freshcoffee_staff', (array) $user->roles, true)) {
                return new WP_Error('rest_forbidden', 'No tienes permiso para buscar órdenes.', array('status' => 403));
            }
            return true;
        },
        'args' => array(
            'id' => array(
                'required' => true,
                'sanitize_callback' => 'absint'
            )
        )
    ));
    //Ruta 8 Ruta de reporte del los ordenes y items
    register_rest_route($namespace, '/reports', array(
        'methods' => 'GET',
        'callback' => 'ticketera_generate_report',
        'permission_callback' => function() {
            return current_user_can('manage_options');
        },
        'args' => array(
            'from' => array(
                'required' => false,
                'sanitize_callback' => 'sanitize_text_field'
            ),
            'to' => array(
                'required' => false,
                'sanitize_callback' => 'sanitize_text_field'
            ),
            'category' => array(
                'required' => false,
                'sanitize_callback' => 'sanitize_text_field'
            ),
            'service' => array(
                'required' => false,
                'sanitize_callback' => 'absint'
            ),
            'priority' => array(
                'required' => false,
                'sanitize_callback' => 'sanitize_text_field'
            ),
            'type' => array(
                'required' => false,
                'default' => 'general',
                'sanitize_callback' => 'sanitize_text_field'
            ),
            'group_by' => array(
                'required' => false,
                'default' => 'day',
                'sanitize_callback' => 'sanitize_text_field'
            )
        )
    ));
    //Ruta 9 Ruta de opciones
    register_rest_route($namespace, '/reports/options', array(
        'methods' => 'GET',
        'callback' => 'ticketera_report_options',
        'permission_callback' => function() {
            return current_user_can('manage_options');
        }
    ));
    //Ruta 10 Listar técnicos disponibles para asignaciones administrativas.
    register_rest_route($namespace, '/staff-users', array(
        'methods' => WP_REST_Server::READABLE,
        'callback' => 'ticketera_get_staff_users',
        'permission_callback' => function () {
            return current_user_can('manage_options');
        },
    ));
    //Ruta 11 Asignar un técnico adicional a un Item.
    register_rest_route($namespace, '/order-items/(?P<id>\d+)/assignments', array(
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => 'ticketera_admin_assign_staff_to_item',
            'permission_callback' => function () {
                return current_user_can('manage_options');
            },
            'args' => array(
                'staff_user_id' => array(
                    'required' => true,
                    'sanitize_callback' => 'absint',
                    'validate_callback' => function ($value) {return is_numeric($value) && (int) $value > 0;},
                ),
                'notes' => array('required' => false,),
            ),
        )
    );
    //Ruta 12 Retirar una asignación.
    register_rest_route($namespace, '/assignments/(?P<assignment_id>\d+)/remove', array(
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => 'ticketera_admin_remove_assignment',
            'permission_callback' => function () {
                return current_user_can('manage_options');
            },
            'args' => array('reason' => array('required' => false,),),
        )
    );
}
/**Autoriza la creación de órdenes mediante una sesión OTP.*/
function ticketera_customer_order_permission($request) {
    // Comprobar primero la credencial interna Astro -> WordPress.
    $internal_auth = RCU_Core_OTP::authorize_internal_request();
    if (is_wp_error($internal_auth)) {
        return $internal_auth;
    }
    // Obtener la sesión OTP enviada por Astro.
    $customer_session = $request->get_header(
        'X-RCU-Customer-Session'
    );
    if (!is_string($customer_session) || $customer_session === '') {
        return new WP_Error(
            'rcu_customer_session_missing',
            'Debes verificar tu correo antes de crear una orden.',
            array('status' => 401)
        );
    }
    // La sesión debe permitir exclusivamente crear órdenes.
    $session = RCU_Core_OTP::validate_session(
        $customer_session,
        'create_order'
    );
    if (is_wp_error($session)) {
        return $session;
    }
    return true;
}
/** Autoriza la subida de imágenes de clientes. Exige la credencial interna y una sesión OTP create_order.*/
function ticketera_customer_upload_image_permission($request) {
    if (!class_exists('RCU_Core_OTP')) {
        return new WP_Error(
            'rcu_otp_unavailable',
            'El servicio de verificación no está disponible.',
            array('status' => 503)
        );
    }
    $internal_auth = RCU_Core_OTP::authorize_internal_request();
    if (is_wp_error($internal_auth)) {
        return $internal_auth;
    }
    $customer_token = $request->get_header(
        'X-RCU-Customer-Session'
    );

    if (!is_string($customer_token) || $customer_token === '') {
        return new WP_Error(
            'rcu_customer_session_missing',
            'Debes verificar tu correo antes de subir imágenes.',
            array('status' => 401)
        );
    }
    $session = RCU_Core_OTP::validate_session(
        $customer_token,
        'create_order'
    );
    if (is_wp_error($session)) {
        return $session;
    }
    return true;
}
/**Autoriza la consulta de órdenes mediante una sesión OTP tracking.*/
function ticketera_customer_tracking_permission($request) {
    // Comprobar que el servicio OTP esté disponible.
    if (!class_exists('RCU_Core_OTP')) {
        return new WP_Error(
            'rcu_otp_unavailable',
            'El servicio de verificación no está disponible.',
            array('status' => 503)
        );
    }
    // Comprobar la credencial interna Astro -> WordPress.
    $internal_auth = RCU_Core_OTP::authorize_internal_request();
    if (is_wp_error($internal_auth)) {
        return $internal_auth;
    }
    // Obtener la sesión OTP enviada por Astro.
    $customer_token = $request->get_header(
        'X-RCU-Customer-Session'
    );
    if (!is_string($customer_token) || $customer_token === '') {
        return new WP_Error(
            'rcu_customer_session_missing',
            'Debes verificar tu identidad para consultar tus órdenes.',
            array('status' => 401)
        );
    }
    // Exigir exclusivamente una sesión de seguimiento.
    $session = RCU_Core_OTP::validate_session(
        $customer_token,
        'tracking'
    );
    if (is_wp_error($session)) {
        return $session;
    }
    return true;
}
/**Recupera todas las órdenes del cliente autenticado mediante OTP. La identidad se obtiene exclusivamente de la sesión tracking. No acepta DNI ni otros datos de identidad enviados por el navegador.*/
function ticketera_customer_get_orders(WP_REST_Request $request) {
    // Comprobar disponibilidad del servicio OTP.
    if (!class_exists('RCU_Core_OTP')) {
        return new WP_Error(
            'rcu_otp_unavailable',
            'El servicio de seguimiento no está disponible.',
            array('status' => 503)
        );
    }

    // Obtener y validar nuevamente la sesión OTP.
    $customer_token = $request->get_header(
        'X-RCU-Customer-Session'
    );

    if (!is_string($customer_token) || $customer_token === '') {
        return new WP_Error(
            'rcu_customer_session_missing',
            'Debes verificar tu identidad para consultar tus órdenes.',
            array('status' => 401)
        );
    }

    $session = RCU_Core_OTP::validate_session(
        $customer_token,
        'tracking'
    );

    if (is_wp_error($session)) {
        return $session;
    }

    // El DNI procede exclusivamente de la sesión validada.
    $dni = sanitize_text_field($session['dni'] ?? '');

    if (!preg_match('/^[0-9]{8}$/', $dni)) {
        return new WP_Error(
            'rcu_invalid_customer_identity',
            'No se pudo validar la identidad del cliente.',
            array('status' => 403)
        );
    }

    // Buscar todas las órdenes asociadas al DNI.
    $order_ids = get_posts(array(
        'post_type'      => 'ticket_order',
        'post_status'    => 'publish',
        'posts_per_page' => -1,
        'meta_key'       => '_rcu_customer_dni',
        'meta_value'     => $dni,
        'orderby'        => 'date',
        'order'          => 'DESC',
        'fields'         => 'ids',
        'no_found_rows'  => true,
    ));

    // El cliente todavía no tiene órdenes registradas.
    if (empty($order_ids)) {
        $response = new WP_REST_Response(
            array(
                'count'  => 0,
                'orders' => array(),
            ),
            200
        );

        $response->header(
            'Cache-Control',
            'no-store, no-cache, must-revalidate, max-age=0'
        );
        $response->header('Pragma', 'no-cache');

        return $response;
    }

    // Recuperar todos los tickets asociados a las órdenes encontradas.
    $item_ids = get_posts(array(
        'post_type'      => 'ticket_order_item',
        'post_status'    => 'publish',
        'posts_per_page' => -1,
        'meta_query'     => array(
            array(
                'key'     => 'order_id',
                'value'   => array_map('absint', $order_ids),
                'compare' => 'IN',
                'type'    => 'NUMERIC',
            ),
        ),
        'orderby'        => 'date',
        'order'          => 'ASC',
        'fields'         => 'ids',
        'no_found_rows'  => true,
    ));

    // Organizar los tickets por ID de orden.
    $items_by_order = array();

    foreach ($order_ids as $order_id) {
        $items_by_order[$order_id] = array();
    }

    foreach ($item_ids as $item_id) {
        $related_order_id = absint(
            get_post_meta($item_id, 'order_id', true)
        );

        if (
            !$related_order_id ||
            !isset($items_by_order[$related_order_id])
        ) {
            continue;
        }

        // Recuperar y validar los identificadores de imágenes.
        $raw_image_ids = get_post_meta(
            $item_id,
            'item_images',
            true
        );

        if (!is_array($raw_image_ids)) {
            $raw_image_ids = array();
        }

        $image_ids = array();

        foreach ($raw_image_ids as $image_id) {
            $image_id = absint($image_id);

            if (
                !$image_id ||
                in_array($image_id, $image_ids, true)
            ) {
                continue;
            }

            // Comprobar que el adjunto pertenece a este sistema.
            if (get_post_type($image_id) !== 'attachment') {
                continue;
            }

            if (get_post_meta($image_id, '_rcu_customer_upload', true) !== '1') {
                continue;
            }

            $image_ids[] = $image_id;
        }

        $has_images = !empty($image_ids);

        // Recuperar el ticket sin exponer datos de otros usuarios.
        $items_by_order[$related_order_id][] = array(
            'id'           => absint($item_id),
            'title'        => get_the_title($item_id),
            'service_id'   => absint(
                get_post_meta($item_id, 'service_id', true)
            ),
            'status'       => sanitize_text_field(
                get_post_meta($item_id, 'status', true)
            ),
            'priority'     => sanitize_text_field(
                get_post_meta($item_id, 'priority', true)
            ),
            'quantity'     => absint(
                get_post_meta($item_id, 'quantity', true)
            ),
            'description'  => sanitize_textarea_field(
                get_post_meta($item_id, 'description', true)
            ),
            'created_at'   => get_post_field(
                'post_date',
                $item_id
            ),
            'resolved_at'  => sanitize_text_field(
                get_post_meta($item_id, 'resolved_at', true)
            ),
            'cancelled_at' => sanitize_text_field(
                get_post_meta($item_id, 'cancelled_at', true)
            ),
            'solution'     => sanitize_textarea_field(
                get_post_meta($item_id, 'solution', true)
            ),
            'has_images'   => $has_images,
            'image_ids'    => $image_ids,
        );
    }

    // Construir la respuesta de las órdenes.
    $orders = array();

    foreach ($order_ids as $order_id) {
        $order_items = $items_by_order[$order_id];

        $orders[] = array(
            'id'          => absint($order_id),
            'created_at'  => get_post_field(
                'post_date',
                $order_id
            ),
            'status'      => sanitize_text_field(
                get_post_meta($order_id, 'status', true)
            ),
            'description' => sanitize_textarea_field(
                get_post_meta($order_id, 'description', true)
            ),
            'total'       => absint(
                get_post_meta($order_id, 'total', true)
            ),
            'items_count' => count($order_items),
            'items'       => $order_items,
        );
    }

    // Evitar que la información de seguimiento sea almacenada en caché.
    $response = new WP_REST_Response(
        array(
            'count'  => count($orders),
            'orders' => $orders,
        ),
        200
    );

    $response->header(
        'Cache-Control',
        'no-store, no-cache, must-revalidate, max-age=0'
    );
    $response->header('Pragma', 'no-cache');

    return $response;
}
/** Calcula la huella de una sesión usando el mismo mecanismo de hash que utiliza RCU_Core_OTP.*/
function ticketera_customer_image_session_hash($token) {
    return hash_hmac('sha256', (string) $token, wp_salt('auth'));
}
/**Recibe y almacena una imagen perteneciente a una sesión OTP.
 * FormData:
 * - file: archivo JPG/JPEG o PNG.
 * Límites:
 * - 5 MB por imagen.
 * - 25 megapíxeles por imagen.
 * - Formatos JPEG y PNG.*/
function ticketera_customer_upload_image(WP_REST_Request $request) {
    // 1. Revalidar la sesión OTP dentro del callback.
    $customer_token = $request->get_header(
        'X-RCU-Customer-Session'
    );
    $session = RCU_Core_OTP::validate_session(
        $customer_token,
        'create_order'
    );
    if (is_wp_error($session)) {
        return $session;
    }
    // 2. Calcular y validar la propiedad antes de almacenar el archivo.
    $session_hash = ticketera_customer_image_session_hash(
        $customer_token
    );
    if (
        !is_string($session_hash) ||
        !preg_match('/^[a-f0-9]{64}$/i', $session_hash)
    ) {
        return new WP_Error(
            'rcu_image_session_invalid',
            'No se pudo validar la propiedad de la imagen.',
            array('status' => 403)
        );
    }
    // 3. Recuperar el archivo multipart.
    $files = $request->get_file_params();

    if (
        !isset($files['file']) ||
        !is_array($files['file'])
    ) {
        return new WP_Error(
            'rcu_image_missing',
            'No se recibió ninguna imagen.',
            array('status' => 400)
        );
    }
    $file = $files['file'];
    if (
        !isset(
            $file['error'],
            $file['tmp_name'],
            $file['name']
        ) ||
        !is_string($file['tmp_name']) ||
        !is_string($file['name']) ||
        $file['name'] === ''
    ) {
        return new WP_Error(
            'rcu_image_upload_invalid',
            'Los datos del archivo recibido no son válidos.',
            array('status' => 400)
        );
    }
    // 4. Interpretar los errores de subida de PHP.
    $upload_error = (int) $file['error'];

    if ($upload_error !== UPLOAD_ERR_OK) {

        if (
            $upload_error === UPLOAD_ERR_INI_SIZE ||
            $upload_error === UPLOAD_ERR_FORM_SIZE
        ) {
            return new WP_Error(
                'rcu_image_too_large',
                'La imagen supera el límite permitido por el servidor.',
                array('status' => 413)
            );
        }

        if (
            $upload_error === UPLOAD_ERR_NO_TMP_DIR ||
            $upload_error === UPLOAD_ERR_CANT_WRITE ||
            $upload_error === UPLOAD_ERR_EXTENSION
        ) {
            return new WP_Error(
                'rcu_image_server_upload_error',
                'El servidor no pudo procesar la subida.',
                array('status' => 500)
            );
        }

        return new WP_Error(
            'rcu_image_upload_invalid',
            'No se pudo recibir correctamente la imagen.',
            array('status' => 400)
        );
    }
    // 5. Comprobar el archivo temporal.
    if (
        !is_uploaded_file($file['tmp_name']) ||
        !is_file($file['tmp_name']) ||
        !is_readable($file['tmp_name'])
    ) {
        return new WP_Error(
            'rcu_image_temp_invalid',
            'El archivo temporal no es válido.',
            array('status' => 400)
        );
    }
    // 6. Validar el tamaño real.
    $max_size = 5 * 1024 * 1024;
    $real_size = filesize($file['tmp_name']);

    if (
        $real_size === false ||
        $real_size <= 0
    ) {
        return new WP_Error(
            'rcu_image_size_invalid',
            'No se pudo determinar el tamaño de la imagen.',
            array('status' => 400)
        );
    }

    if ($real_size > $max_size) {
        return new WP_Error(
            'rcu_image_too_large',
            'La imagen debe pesar como máximo 5 MB.',
            array('status' => 413)
        );
    }
    // 7. Comprobar el contenido real de la imagen.
    $image_info = @getimagesize($file['tmp_name']);

    if (
        !$image_info ||
        empty($image_info['mime']) ||
        !isset(
            $image_info[0],
            $image_info[1],
            $image_info[2]
        )
    ) {
        return new WP_Error(
            'rcu_image_content_invalid',
            'El archivo no contiene una imagen válida.',
            array('status' => 415)
        );
    }

    $allowed_mimes = array(
        'image/jpeg' => array(
            'extension' => array('jpg', 'jpeg'),
            'image_type' => IMAGETYPE_JPEG,
        ),
        'image/png' => array(
            'extension' => array('png'),
            'image_type' => IMAGETYPE_PNG,
        ),
    );

    $real_mime = $image_info['mime'];
    $width = (int) $image_info[0];
    $height = (int) $image_info[1];
    $image_type = (int) $image_info[2];

    if (
        !isset($allowed_mimes[$real_mime]) ||
        $image_type !== $allowed_mimes[$real_mime]['image_type']
    ) {
        return new WP_Error(
            'rcu_image_type_invalid',
            'Solo se permiten imágenes JPG, JPEG y PNG.',
            array('status' => 415)
        );
    }

    // 8. Limitar dimensiones para evitar imágenes desproporcionadas.
    $max_dimension = 10000;
    $max_pixels = 25000000;

    if (
        $width <= 0 ||
        $height <= 0 ||
        $width > $max_dimension ||
        $height > $max_dimension ||
        $width > (int) floor($max_pixels / $height)
    ) {
        return new WP_Error(
            'rcu_image_dimensions_invalid',
            'Las dimensiones de la imagen superan el límite permitido.',
            array('status' => 413)
        );
    }

    // 9. Comprobar el MIME detectado mediante Fileinfo.
    if (!function_exists('finfo_open')) {
        return new WP_Error(
            'rcu_image_validation_unavailable',
            'El servidor no dispone del servicio necesario para validar imágenes.',
            array('status' => 503)
        );
    }

    $finfo = finfo_open(FILEINFO_MIME_TYPE);

    if (!$finfo) {
        return new WP_Error(
            'rcu_image_validation_unavailable',
            'No se pudo iniciar la validación del formato de imagen.',
            array('status' => 503)
        );
    }

    $detected_mime = finfo_file(
        $finfo,
        $file['tmp_name']
    );

    finfo_close($finfo);

    if ($detected_mime !== $real_mime) {
        return new WP_Error(
            'rcu_image_mime_mismatch',
            'El contenido de la imagen no coincide con su formato.',
            array('status' => 415)
        );
    }

    // 10. Comprobar extensión y tipo reconocidos por WordPress.
    $safe_filename = sanitize_file_name($file['name']);

    $checked_file = wp_check_filetype_and_ext(
        $file['tmp_name'],
        $safe_filename,
        array(
            'jpg|jpeg' => 'image/jpeg',
            'png' => 'image/png',
        )
    );

    if (
        empty($checked_file['ext']) ||
        empty($checked_file['type']) ||
        $checked_file['type'] !== $real_mime ||
        !in_array(
            strtolower($checked_file['ext']),
            $allowed_mimes[$real_mime]['extension'],
            true
        )
    ) {
        return new WP_Error(
            'rcu_image_extension_invalid',
            'La extensión del archivo no corresponde a su contenido.',
            array('status' => 415)
        );
    }

    // 11. Cargar las funciones de medios de WordPress.
    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/media.php';
    require_once ABSPATH . 'wp-admin/includes/image.php';

    // 12. Preparar el directorio privado de RCU.
    $uploads = wp_upload_dir(null, false);

    if (
        !empty($uploads['error']) ||
        empty($uploads['basedir']) ||
        empty($uploads['baseurl'])
    ) {
        return new WP_Error(
            'rcu_image_storage_unavailable',
            'No se pudo determinar el directorio de almacenamiento.',
            array('status' => 500)
        );
    }

    $private_dir = trailingslashit($uploads['basedir'])
        . 'rcu-private';

    // No permitir subidas si el directorio privado no está protegido.
    if (
        !is_dir($private_dir) ||
        !is_file($private_dir . '/.htaccess') ||
        !is_writable($private_dir)
    ) {
        return new WP_Error(
            'rcu_private_storage_unavailable',
            'El almacenamiento privado de imágenes no está disponible.',
            array('status' => 503)
        );
    }

    // 13. Redirigir temporalmente las subidas de WordPress.
    $private_upload_filter = static function ($upload_data) use ($private_dir) {
        $private_url = trailingslashit(
            $upload_data['baseurl']
        ) . 'rcu-private';
        $upload_data['path'] = $private_dir;
        $upload_data['url'] = $private_url;
        $upload_data['subdir'] = '/rcu-private';
        return $upload_data;
    };

    $temporary_key = 'rcu_customer_image';

    $previous_file = isset($_FILES[$temporary_key])
        ? $_FILES[$temporary_key]
        : null;

    $file['name'] = $safe_filename;

    $_FILES[$temporary_key] = $file;

    add_filter(
        'upload_dir',
        $private_upload_filter,
        99
    );

    try {

        $attachment_id = media_handle_upload(
            $temporary_key,
            0,
            array(),
            array(
                'test_form' => false,
                'mimes' => array(
                    'jpg|jpeg' => 'image/jpeg',
                    'png' => 'image/png',
                ),
            )
        );

    } finally {

        // Restaurar el comportamiento normal de WordPress.
        remove_filter(
            'upload_dir',
            $private_upload_filter,
            99
        );

        // Restaurar el estado original de $_FILES.
        if ($previous_file === null) {
            unset($_FILES[$temporary_key]);
        } else {
            $_FILES[$temporary_key] = $previous_file;
        }
    }

    if (is_wp_error($attachment_id) || !$attachment_id) {
        return new WP_Error(
            'rcu_image_storage_failed',
            'No se pudo almacenar la imagen.',
            array('status' => 500)
        );
    }

    // 13. Registrar la propiedad de la imagen.
    $owner_saved = update_post_meta(
        $attachment_id,
        '_rcu_customer_session_hash',
        $session_hash
    );

    $marker_saved = update_post_meta(
        $attachment_id,
        '_rcu_customer_upload',
        1
    );

    // Si no se pudo registrar la propiedad, eliminar el adjunto.
    if (!$owner_saved || !$marker_saved) {

        wp_delete_attachment(
            $attachment_id,
            true
        );

        return new WP_Error(
            'rcu_image_ownership_failed',
            'No se pudo registrar la propiedad de la imagen.',
            array('status' => 500)
        );
    }

    // 14. Preparar la respuesta compatible con WordPress REST.
    $attachment = get_post($attachment_id);

    if (!$attachment) {
        wp_delete_attachment($attachment_id, true);

        return new WP_Error(
            'rcu_image_response_failed',
            'No se pudo recuperar la imagen almacenada.',
            array('status' => 500)
        );
    }

    $controller = new WP_REST_Attachments_Controller(
        'attachment'
    );

    $prepared = $controller->prepare_item_for_response(
        $attachment,
        $request
    );

    if (is_wp_error($prepared)) {
        wp_delete_attachment($attachment_id, true);
        return $prepared;
    }

    return new WP_REST_Response(
        $prepared->get_data(),
        201
    );
}
/**
 * Entrega una imagen privada de un ticket.
 *
 * Requiere:
 * - Credencial interna de Astro.
 * - Sesión OTP válida con scope tracking.
 * - Orden perteneciente al DNI autenticado.
 * - Ticket perteneciente a la orden.
 * - Imagen vinculada al ticket.
 * - Adjunto marcado como imagen subida por un cliente.
 * - Archivo físico dentro de uploads/rcu-private/.
 */
function ticketera_customer_get_private_image(WP_REST_Request $request) {

    // 1. Comprobar disponibilidad del servicio OTP.
    if (!class_exists('RCU_Core_OTP')) {
        return new WP_Error(
            'rcu_otp_unavailable',
            'El servicio de seguimiento no está disponible.',
            array('status' => 503)
        );
    }

    // 2. Validar nuevamente la sesión OTP.
    $customer_token = $request->get_header(
        'X-RCU-Customer-Session'
    );

    if (!is_string($customer_token) || $customer_token === '') {
        return new WP_Error(
            'rcu_customer_session_missing',
            'Debes verificar tu identidad.',
            array('status' => 401)
        );
    }

    $session = RCU_Core_OTP::validate_session(
        $customer_token,
        'tracking'
    );

    if (is_wp_error($session)) {
        return $session;
    }

    $dni = sanitize_text_field($session['dni'] ?? '');

    if (!preg_match('/^[0-9]{8}$/', $dni)) {
        return new WP_Error(
            'rcu_customer_identity_invalid',
            'No se pudo validar la identidad.',
            array('status' => 403)
        );
    }

    // 3. Obtener y validar los identificadores.
    $order_id = absint($request['order_id']);
    $item_id = absint($request['item_id']);
    $image_id = absint($request['image_id']);

    if (!$order_id || !$item_id || !$image_id) {
        return new WP_Error(
            'rcu_image_reference_invalid',
            'La referencia de la imagen no es válida.',
            array('status' => 400)
        );
    }

    // 4. Comprobar que la orden pertenece al DNI autenticado.
    $order = get_post($order_id);

    if (
        !$order ||
        $order->post_type !== 'ticket_order' ||
        $order->post_status !== 'publish'
    ) {
        return new WP_Error(
            'rcu_order_not_found',
            'No se encontró la orden solicitada.',
            array('status' => 404)
        );
    }

    $order_dni = (string) get_post_meta(
        $order_id,
        '_rcu_customer_dni',
        true
    );

    if (
        $order_dni === '' ||
        !hash_equals($order_dni, $dni)
    ) {
        return new WP_Error(
            'rcu_order_forbidden',
            'No tienes permiso para consultar esta imagen.',
            array('status' => 403)
        );
    }

    // 5. Comprobar que el ticket pertenece a la orden.
    $item = get_post($item_id);

    if (
        !$item ||
        $item->post_type !== 'ticket_order_item' ||
        $item->post_status !== 'publish'
    ) {
        return new WP_Error(
            'rcu_item_not_found',
            'No se encontró el ticket solicitado.',
            array('status' => 404)
        );
    }

    $related_order_id = absint(
        get_post_meta($item_id, 'order_id', true)
    );

    if ($related_order_id !== $order_id) {
        return new WP_Error(
            'rcu_item_forbidden',
            'El ticket no pertenece a esta orden.',
            array('status' => 403)
        );
    }

    // 6. Comprobar que la imagen está vinculada al ticket.
    $image_ids = get_post_meta(
        $item_id,
        'item_images',
        true
    );

    if (!is_array($image_ids)) {
        return new WP_Error(
            'rcu_image_not_found',
            'No se encontró la imagen solicitada.',
            array('status' => 404)
        );
    }

    $image_ids = array_map('absint', $image_ids);

    if (!in_array($image_id, $image_ids, true)) {
        return new WP_Error(
            'rcu_image_forbidden',
            'Esta imagen no pertenece al ticket solicitado.',
            array('status' => 403)
        );
    }

    // 7. Comprobar que el adjunto es una imagen de cliente.
    $attachment = get_post($image_id);

    if (
        !$attachment ||
        $attachment->post_type !== 'attachment'
    ) {
        return new WP_Error(
            'rcu_attachment_not_found',
            'No se encontró el archivo solicitado.',
            array('status' => 404)
        );
    }

    $customer_upload = get_post_meta(
        $image_id,
        '_rcu_customer_upload',
        true
    );

    $session_hash = get_post_meta(
        $image_id,
        '_rcu_customer_session_hash',
        true
    );

    if (
        (string) $customer_upload !== '1' ||
        !is_string($session_hash) ||
        !preg_match('/^[a-f0-9]{64}$/i', $session_hash)
    ) {
        return new WP_Error(
            'rcu_image_ownership_invalid',
            'No se pudo verificar la propiedad de la imagen.',
            array('status' => 403)
        );
    }

    // 8. Determinar la ubicación privada real.
    $uploads = wp_upload_dir(null, false);

    if (
        !empty($uploads['error']) ||
        empty($uploads['basedir'])
    ) {
        return new WP_Error(
            'rcu_private_storage_unavailable',
            'El almacenamiento privado no está disponible.',
            array('status' => 503)
        );
    }

    $private_dir = trailingslashit($uploads['basedir'])
        . 'rcu-private';

    $private_real_dir = realpath($private_dir);

    if (
        $private_real_dir === false ||
        !is_dir($private_real_dir)
    ) {
        return new WP_Error(
            'rcu_private_storage_unavailable',
            'No se encontró el almacenamiento privado.',
            array('status' => 503)
        );
    }

    // 9. Recuperar el archivo físico asociado al adjunto.
    $attached_file = get_attached_file($image_id, true);

    if (
        !is_string($attached_file) ||
        $attached_file === ''
    ) {
        return new WP_Error(
            'rcu_image_file_missing',
            'No se encontró el archivo físico.',
            array('status' => 404)
        );
    }

    $real_file = realpath($attached_file);

    if (
        $real_file === false ||
        !is_file($real_file) ||
        !is_readable($real_file)
    ) {
        return new WP_Error(
            'rcu_image_file_missing',
            'El archivo de imagen no está disponible.',
            array('status' => 404)
        );
    }

    // 10. Impedir que se entreguen archivos fuera de rcu-private.
    $normalized_dir = trailingslashit(
        wp_normalize_path($private_real_dir)
    );

    $normalized_file = wp_normalize_path($real_file);

    if (strpos($normalized_file, $normalized_dir) !== 0) {
        return new WP_Error(
            'rcu_image_path_forbidden',
            'El archivo no está almacenado en una ubicación privada.',
            array('status' => 403)
        );
    }

    // 11. Validar el formato real del archivo.
    $allowed_mimes = array(
        'image/jpeg',
        'image/png',
    );

    $attachment_mime = get_post_mime_type($image_id);

    if (
        !in_array($attachment_mime, $allowed_mimes, true) ||
        !function_exists('finfo_open')
    ) {
        return new WP_Error(
            'rcu_image_type_invalid',
            'El formato del archivo no está permitido.',
            array('status' => 415)
        );
    }

    $finfo = finfo_open(FILEINFO_MIME_TYPE);

    if (!$finfo) {
        return new WP_Error(
            'rcu_image_validation_unavailable',
            'No se pudo validar el formato de la imagen.',
            array('status' => 503)
        );
    }

    $real_mime = finfo_file($finfo, $real_file);

    finfo_close($finfo);

    if ($real_mime !== $attachment_mime) {
        return new WP_Error(
            'rcu_image_mime_mismatch',
            'El formato real del archivo no coincide con su registro.',
            array('status' => 415)
        );
    }

    // 12. Limitar el tamaño de lectura.
    $file_size = filesize($real_file);

    if (
        $file_size === false ||
        $file_size <= 0 ||
        $file_size > 5 * 1024 * 1024
    ) {
        return new WP_Error(
            'rcu_image_size_invalid',
            'El tamaño de la imagen no es válido.',
            array('status' => 413)
        );
    }

    // 13. Leer el archivo antes de preparar la respuesta.
    $image_contents = file_get_contents($real_file);

    if ($image_contents === false) {
        return new WP_Error(
            'rcu_image_read_failed',
            'No se pudo leer la imagen.',
            array('status' => 500)
        );
    }

    // 14. Preparar una respuesta que será servida como binario.
    $response = new WP_REST_Response(
        array(
            'rcu_private_image' => true,
        ),
        200
    );

    $response->header(
        'Cache-Control',
        'private, no-store, no-cache, must-revalidate, max-age=0'
    );
    $response->header('Pragma', 'no-cache');

    $filename = sanitize_file_name(
        wp_basename($real_file)
    );

    // Interceptar el envío REST para entregar los bytes de la imagen,
    // no una respuesta JSON.

    $image_route = $request->get_route();

    $binary_filter = static function (
        $served,
        $result,
        $rest_request,
        $server
    ) use (
        $image_route,
        $image_contents,
        $attachment_mime,
        $filename,
        $file_size
    ) {

        // No intervenir si otro filtro ya atendió la respuesta.
        if ($served) {
            return $served;
        }

        // Comprobar que sea exactamente la petición de esta imagen.
        if (
            $rest_request->get_method() !== 'GET' ||
            $rest_request->get_route() !== $image_route
        ) {
            return $served;
        }

        // Verificar que sea una respuesta REST válida.
        if (!($result instanceof WP_REST_Response)) {
            return $served;
        }

        // Verificar la marca interna de respuesta de imagen privada.
        $data = $result->get_data();

        if (
            !is_array($data) ||
            empty($data['rcu_private_image'])
        ) {
            return $served;
        }

        // Entregar los encabezados correspondientes a la imagen.
        header('Content-Type: ' . $attachment_mime, true);
        header('Content-Length: ' . $file_size, true);
        header(
            'Content-Disposition: inline; filename="' . $filename . '"',
            true
        );
        header('X-Content-Type-Options: nosniff', true);
        header(
            'Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0',
            true
        );
        header('Pragma: no-cache', true);

        // Enviar los bytes originales.
        echo $image_contents;

        // Indicar a WordPress que ya se atendió la respuesta.
        return true;
    };

    add_filter(
        'rest_pre_serve_request',
        $binary_filter,
        10,
        4
    );

    return $response;
}
//Evita qie LiteSpeed (y cualquier otro caché intermedio/navegador) guarde las respuestas del namespace ticketera/v1
add_filter('rest_pre_serve_request', 'ticketera_no_cache_headers', 10, 4);
function ticketera_no_cache_headers($served, $result, $request, $server) {
    //Solo aplica a las rutas de nuestro namespace, para no afectar el resto del sitio
    if (strpos($request->get_route(), '/ticketera/v1/') === 0 || $request->get_route() === '/ticketera/v2/customer/upload-image') {
        //nocache_headers() ya trae WordPress, manda Cache-Control, Pragma, Expires
        nocache_headers();
        //Header especifico que LiteSpeed Cache / LiteSpeed Web Server Respeta explicitamente
        header('X-LiteSpeed-Cache-Control: no-cache');
    }
    return $served;
}
/**
 * Actualiza la prioridad de un ticket solo antes de su primera asignación.
 * Bloquea orden y ticket en el mismo orden que RCU_Core_Assignments.
 */
function ticketera_update_item_priority(WP_REST_Request $request) {
    global $wpdb;

    if (!current_user_can('manage_options')) {
        return new WP_Error('rest_forbidden', 'Solo un administrador puede modificar la prioridad.', array('status' => 403));
    }

    $item_id = absint($request->get_param('id'));
    $priority = sanitize_text_field((string) $request->get_param('priority'));
    $allowed_priorities = array('Baja', 'Normal', 'Alta', 'Crítica');

    if (!$item_id || !in_array($priority, $allowed_priorities, true)) {
        return new WP_Error('invalid_priority', 'El ticket o la prioridad no son válidos.', array('status' => 400));
    }

    $item = get_post($item_id);
    if (!$item || $item->post_type !== 'ticket_order_item' || $item->post_status !== 'publish') {
        return new WP_Error('item_not_found', 'No se encontró el ticket indicado.', array('status' => 404));
    }

    $order_id = absint(get_field('order_id', $item_id, false));
    if (!$order_id) {
        return new WP_Error('order_not_found', 'El ticket no tiene una orden válida.', array('status' => 409));
    }

    $transaction_started = false;
    $rollback_error = function($code, $message, $status) use (&$transaction_started, $wpdb) {
        if ($transaction_started) {
            $wpdb->query('ROLLBACK');
            $transaction_started = false;
        }
        return new WP_Error($code, $message, array('status' => $status));
    };

    try {
        if ($wpdb->query('START TRANSACTION') === false) {
            return new WP_Error('priority_transaction_failed', 'No se pudo iniciar la actualización.', array('status' => 500));
        }
        $transaction_started = true;

        // Mantener el mismo orden de bloqueo que las operaciones de asignación.
        $locked_order = $wpdb->get_var($wpdb->prepare(
            "SELECT ID FROM {$wpdb->posts} WHERE ID = %d AND post_type = %s FOR UPDATE",
            $order_id,
            'ticket_order'
        ));
        if (!$locked_order) {
            return $rollback_error('order_not_found', 'La orden ya no está disponible.', 404);
        }

        $locked_item = $wpdb->get_var($wpdb->prepare(
            "SELECT ID FROM {$wpdb->posts} WHERE ID = %d AND post_type = %s AND post_status = %s FOR UPDATE",
            $item_id,
            'ticket_order_item',
            'publish'
        ));
        if (!$locked_item) {
            return $rollback_error('item_not_found', 'El ticket ya no está disponible.', 404);
        }

        $status = (string) get_field('status', $item_id);
        if (in_array($status, array('closed', 'cancelled'), true)) {
            return $rollback_error('priority_locked_terminal', 'No se puede cambiar la prioridad de un ticket cerrado o cancelado.', 409);
        }

        // Consultar todo el historial: incluso una asignación retirada bloquea cambios posteriores.
        if (!class_exists('RCU_Core_Assignments')) {
            return $rollback_error('rcu_assignments_unavailable', 'El módulo de asignaciones no está disponible.', 503);
        }
        $assignments = RCU_Core_Assignments::get_for_ticket($item_id);
        if (is_wp_error($assignments)) {
            return $rollback_error('assignment_history_error', 'No se pudo comprobar el historial de asignaciones.', 500);
        }

        $legacy_staff = get_field('assigned_staff', $item_id);
        if (is_object($legacy_staff)) {
            $legacy_staff = $legacy_staff->ID ?? 0;
        } elseif (is_array($legacy_staff)) {
            $legacy_staff = $legacy_staff['ID'] ?? 0;
        }
        $has_legacy_assignment = absint($legacy_staff) > 0 || !empty(get_field('assigned_at', $item_id));

        if (!empty($assignments) || $has_legacy_assignment) {
            return $rollback_error('priority_locked_assigned', 'La prioridad ya no puede modificarse porque el ticket fue asignado a un técnico.', 409);
        }

        update_field('priority', $priority, $item_id);
        $saved_priority = (string) get_field('priority', $item_id);
        if ($saved_priority !== $priority) {
            return $rollback_error('priority_update_failed', 'No se pudo guardar la prioridad del ticket.', 500);
        }

        if ($wpdb->query('COMMIT') === false) {
            $wpdb->query('ROLLBACK');
            $transaction_started = false;
            return new WP_Error('priority_commit_failed', 'No se pudo confirmar el cambio de prioridad.', array('status' => 500));
        }
        $transaction_started = false;

        return new WP_REST_Response(array(
            'message' => 'Prioridad actualizada correctamente.',
            'item_id' => $item_id,
            'priority' => $saved_priority,
        ), 200);
    } catch (Throwable $error) {
        if ($transaction_started) {
            $wpdb->query('ROLLBACK');
            $transaction_started = false;
        }
        error_log('[RCU] Error al actualizar prioridad del ticket ' . $item_id . ': ' . $error->getMessage());
        return new WP_Error('priority_update_exception', 'Ocurrió un error al actualizar la prioridad.', array('status' => 500));
    }
}

/**Crea una orden y sus tickets después de validar la sesión OTP. La identidad del cliente se obtiene de la sesión verificada y de la tabla dni_test, no de los datos enviados por el navegador.*/
function create_order_with_items(WP_REST_Request $request) {
    global $wpdb;
    // Revalidar la sesión dentro del callback.
    $customer_token = $request->get_header(
        'X-RCU-Customer-Session'
    );
    $session = RCU_Core_OTP::validate_session(
        $customer_token,
        'create_order'
    );
    if (is_wp_error($session)) {
        return $session;
    }
    $body = $request->get_json_params();
    if (!is_array($body)) {
        return new WP_Error(
            'invalid_request_body',
            'Los datos enviados no son válidos.',
            array('status' => 400)
        );
    }
    // Validar la lista de tickets antes de insertar la orden.
    if (
        empty($body['items']) ||
        !is_array($body['items']) ||
        count($body['items']) > 30
    ) {
        return new WP_Error(
            'invalid_items',
            'La orden debe contener entre 1 y 30 tickets.',
            array('status' => 400)
        );
    }
    // Recuperar los datos del cliente a partir del DNI verificado.
    $dni_table = RCU_Core_DB::table('dni_test');

    $customer = $wpdb->get_row(
        $wpdb->prepare(
            "SELECT *
             FROM {$dni_table}
             WHERE dni = %s
             LIMIT 1",
            $session['dni']
        ),
        ARRAY_A
    );

    if (!$customer) {
        return new WP_Error(
            'rcu_customer_not_found',
            'No se encontraron los datos del cliente verificado.',
            array('status' => 404)
        );
    }

    // Identidad y datos de contacto procedentes de la base de datos.
    $client_name = trim(
        sanitize_text_field($customer['first_name'] ?? '') .
        ' ' .
        sanitize_text_field($customer['last_name'] ?? '')
    );

    $client_email = sanitize_email(
        $customer['email'] ?? ''
    );

    $client_phone = sanitize_text_field(
        $customer['phone'] ?? ''
    );

    $client_office = sanitize_text_field(
        $customer['office'] ?? ''
    );

    if (
        $client_name === '' ||
        !is_email($client_email) ||
        $client_office === ''
    ) {
        return new WP_Error(
            'rcu_customer_data_incomplete',
            'Los datos registrados del cliente están incompletos. Contacta con el administrador.',
            array('status' => 422)
        );
    }

    // Validar los tickets y preparar los datos antes de crear registros.
    $validated_items = array();
    $calculated_content = array();

    foreach ($body['items'] as $item) {

        if (!is_array($item)) {
            return new WP_Error(
                'invalid_item',
                'Uno de los tickets contiene datos no válidos.',
                array('status' => 400)
            );
        }

        $service_id = absint($item['id'] ?? 0);
        $quantity = absint($item['quantity'] ?? 0);
        $item_name = sanitize_text_field($item['name'] ?? '');

        if (
            !$service_id ||
            !$quantity ||
            $quantity > 100 ||
            $item_name === ''
        ) {
            return new WP_Error(
                'invalid_item_data',
                'Uno de los tickets tiene un servicio, nombre o cantidad no válida.',
                array('status' => 400)
            );
        }

        // Comprobar que el servicio existe y está publicado.
        $service = get_post($service_id);

        if (
            !$service ||
            $service->post_status !== 'publish'
        ) {
            return new WP_Error(
                'invalid_service',
                'Uno de los servicios seleccionados no está disponible.',
                array('status' => 400)
            );
        }

        $images = array();

        if (isset($item['images'])) {
        
            if (!is_array($item['images'])) {
                return new WP_Error(
                    'invalid_images',
                    'La lista de imágenes no es válida.',
                    array('status' => 400)
                );
            }
        
            // Máximo de 6 imágenes por ticket.
            if (count($item['images']) > 6) {
                return new WP_Error(
                    'too_many_images',
                    'Cada ticket puede tener como máximo 6 imágenes.',
                    array('status' => 400)
                );
            }
        
            // Calcular una sola vez el hash de la sesión OTP actual.
            $current_session_hash = ticketera_customer_image_session_hash(
                $customer_token
            );
        
            if (
                !is_string($current_session_hash) ||
                $current_session_hash === ''
            ) {
                return new WP_Error(
                    'invalid_customer_session',
                    'No se pudo validar la sesión del cliente.',
                    array('status' => 403)
                );
            }
        
            // Evitar que un mismo adjunto se incluya más de una vez.
            $seen_image_ids = array();
        
            foreach ($item['images'] as $raw_image_id) {
        
                // Validar que el identificador sea un entero positivo.
                if (
                    !is_scalar($raw_image_id) ||
                    !ctype_digit((string) $raw_image_id) ||
                    (int) $raw_image_id <= 0
                ) {
                    return new WP_Error(
                        'invalid_attachment',
                        'Una de las imágenes adjuntas no es válida.',
                        array('status' => 400)
                    );
                }
        
                $image_id = (int) $raw_image_id;
        
                // Comprobar que el registro sea un adjunto de WordPress.
                if (get_post_type($image_id) !== 'attachment') {
                    return new WP_Error(
                        'invalid_attachment',
                        'Una de las imágenes adjuntas no es válida.',
                        array('status' => 400)
                    );
                }
        
                // Comprobar que fue subida mediante el endpoint de clientes.
                $upload_marker = get_post_meta(
                    $image_id,
                    '_rcu_customer_upload',
                    true
                );
        
                if ((string) $upload_marker !== '1') {
                    return new WP_Error(
                        'invalid_attachment_origin',
                        'Una de las imágenes no fue subida mediante el formulario autorizado.',
                        array('status' => 403)
                    );
                }
        
                // Recuperar el hash de la sesión propietaria de la imagen.
                $image_session_hash = get_post_meta(
                    $image_id,
                    '_rcu_customer_session_hash',
                    true
                );
        
                // Comprobar que la imagen pertenezca a la sesión actual.
                if (
                    !is_string($image_session_hash) ||
                    !hash_equals(
                        $current_session_hash,
                        $image_session_hash
                    )
                ) {
                    return new WP_Error(
                        'attachment_session_mismatch',
                        'Una de las imágenes no pertenece a la sesión actual del cliente.',
                        array('status' => 403)
                    );
                }
        
                // Rechazar identificadores duplicados.
                if (isset($seen_image_ids[$image_id])) {
                    return new WP_Error(
                        'duplicate_attachment',
                        'No se puede adjuntar la misma imagen más de una vez.',
                        array('status' => 400)
                    );
                }
        
                $seen_image_ids[$image_id] = true;
                $images[] = $image_id;
            }
        }

        $validated_item = array(
            'id' => $service_id,
            'name' => $item_name,
            'quantity' => $quantity,
            // La prioridad inicial la establece el servidor.
            // Se ignora cualquier valor enviado por el cliente.
            'priority' => 'Normal',
            'description' => sanitize_textarea_field(
                $item['description'] ?? ''
            ),
            'images' => $images,
        );

        $validated_items[] = $validated_item;

        $calculated_content[] = sprintf(
            '%s (Cantidad: %d)',
            $item_name,
            $quantity
        );
    }

    // Calcular el total de máquinas usando exclusivamente
    // las cantidades de los tickets previamente validados.
    $total = 0;
    
    foreach ($validated_items as $validated_item) {
        $total += (int) $validated_item['quantity'];
    }

    $description = sanitize_textarea_field(
        $body['description'] ?? ''
    );

    $content = implode("\n", $calculated_content);

    // Crear la orden.
    $order_id = wp_insert_post(
        array(
            'post_type' => 'ticket_order',
            'post_title' => 'Orden de: ' . $client_name,
            'post_status' => 'publish',
        ),
        true
    );

    if (is_wp_error($order_id) || !$order_id) {
        return new WP_Error(
            'order_creation_failed',
            'No se pudo crear la orden.',
            array('status' => 500)
        );
    }

    // Registrar los datos de la orden.
    update_field('name', $client_name, $order_id);
    update_field('office', $client_office, $order_id);
    update_field('email', $client_email, $order_id);
    update_field('phone', $client_phone, $order_id);
    update_field('total', $total, $order_id);
    update_field('description', $description, $order_id);
    update_field('status', 'pending', $order_id);
    // Asociar la orden al DNI de la sesión OTP verificada.
    update_post_meta(
        $order_id,
        '_rcu_customer_dni',
        sanitize_text_field($session['dni'])
    );

    $created_items = array();
    $creation_failed = false;

    // Crear todos los tickets.
    foreach ($validated_items as $item) {

        $item_id = wp_insert_post(
            array(
                'post_type' => 'ticket_order_item',
                'post_title' => $item['name'],
                'post_status' => 'publish',
            ),
            true
        );

        if (is_wp_error($item_id) || !$item_id) {
            $creation_failed = true;
            break;
        }

        $created_items[] = array(
            'ticket' => $item_id,
            'name' => $item['name'],
            'priority' => $item['priority'],
            'quantity' => $item['quantity'],
        );

        update_field('order_id', $order_id, $item_id);
        update_field('service_id', $item['id'], $item_id);
        update_field('quantity', $item['quantity'], $item_id);
        update_field('priority', $item['priority'], $item_id);
        update_field('status', 'pending', $item_id);
        update_field('description', $item['description'], $item_id);

        update_post_meta(
            $item_id,
            'item_images',
            $item['images']
        );

        $term_ids = wp_get_post_terms(
            $item['id'],
            'ticket_categories',
            array('fields' => 'ids')
        );

        if (!is_wp_error($term_ids) && !empty($term_ids)) {
            wp_set_post_terms(
                $item_id,
                $term_ids,
                'ticket_categories'
            );
        }
    }

    // Si falla algún ticket, eliminar los registros creados.
    if ($creation_failed) {

        foreach ($created_items as $created_item) {
            wp_delete_post(
                (int) $created_item['ticket'],
                true
            );
        }

        wp_delete_post($order_id, true);

        return new WP_Error(
            'order_items_creation_failed',
            'No se pudo completar la creación de todos los tickets. No se creó la orden.',
            array('status' => 500)
        );
    }

    // Enviar el resumen a la dirección registrada del cliente.
    $email_sent = false;

    if (is_email($client_email)) {
        $email_sent = ticketera_send_order_summary_email(
            $client_email,
            $order_id,
            $client_name,
            $client_office,
            $client_phone,
            $created_items
        );
    }

    return new WP_REST_Response(
        array(
            'id' => $order_id,
            'tickets' => wp_list_pluck(
                $created_items,
                'ticket'
            ),
            'email_sent' => $email_sent,
        ),
        201
    );
}
//Solo administradores y staff pueden ver correo y telefono del cliente
function ticketera_can_view_client_contact() {
    $user = wp_get_current_user();
    return $user && $user->exists() && (bool) array_intersect(array('administrator', 'freshcoffee_staff'), (array) $user->roles);
}
//Envía al cliente el correo con el resumen de la orden, su numero y los numeros de ticket
function ticketera_send_order_summary_email($to, $order_id, $name, $office, $phone, $items) {
    $total = array_sum(wp_list_pluck($items, 'quantity'));
    $rows = '';
    foreach ($items as $it) {
        $rows .= '<tr>'
            . '<td style="padding:6px 10px;border:1px solid #ddd;">#' . (int) $it['ticket'] . '</td>'
            . '<td style="padding:6px 10px;border:1px solid #ddd;">' . esc_html($it['name']) . '</td>'
            . '<td style="padding:6px 10px;border:1px solid #ddd;">' . esc_html($it['priority']) . '</td>'
            . '<td style="padding:6px 10px;border:1px solid #ddd;text-align:center;">' . (int) $it['quantity'] . '</td>'
            . '</tr>';
    }
    $body = '<div style="font-family:Arial,sans-serif;color:#222;max-width:600px;">'
        . '<h2>Resumen de tu orden</h2>'
        . '<p>Hola ' . esc_html($name) . ', recibimos tu pedido correctamente.</p>'
        . '<p><strong>Número de orden:</strong> #' . (int) $order_id . '<br>'
        . '<strong>Oficina:</strong> ' . esc_html($office) . '<br>'
        . '<strong>Teléfono:</strong> ' . esc_html($phone) . '</p>'
        . '<table style="border-collapse:collapse;width:100%;font-size:14px;">'
        . '<thead><tr style="background:#f3f3f3;">'
        . '<th style="padding:6px 10px;border:1px solid #ddd;text-align:left;">Ticket</th>'
        . '<th style="padding:6px 10px;border:1px solid #ddd;text-align:left;">Servicio</th>'
        . '<th style="padding:6px 10px;border:1px solid #ddd;text-align:left;">Prioridad</th>'
        . '<th style="padding:6px 10px;border:1px solid #ddd;">Nro de equipos</th>'
        . '</tr></thead><tbody>' . $rows . '</tbody></table>'
        . '<p><strong>Total de operaciones:</strong> ' . (int) $total . '</p>'
        . '<p style="color:#777;font-size:12px;">Este es un mensaje automático, por favor no respondas a este correo.</p>'
        . '</div>';
    $headers = array('Content-Type: text/html; charset-UTF-8');
    return (bool) wp_mail($to, 'Resumen de tu orden #' . (int) $order_id, $body, $headers);
}
/** Determina si un usuario puede consultar un Item. La visibilidad se concede cuando:
 * - El usuario es administrador.
 * - El Item pertenece a su categoría.
 * - Existe una asignación RCU Core propia, incluso histórica.
 * - El campo ACF assigned_staff corresponde al usuario.
 * Esta función NO concede permisos de modificación.*/
function ticketera_user_can_view_order_item($item_id, $user_id = 0) {
    $item_id = absint($item_id);
    $user_id = absint($user_id);
    if (!$user_id) {
        $user_id = get_current_user_id();
    }
    if (!$item_id || !$user_id) {
        return false;
    }
    $item = get_post($item_id);
    if (!$item || $item->post_type !== 'ticket_order_item' || $item->post_status !== 'publish') {
        return false;
    }
    // El administrador puede consultar todos los Items.
    if (user_can($user_id, 'manage_options')) {
        return true;
    }
    // 1. Comprobar categoría del usuario.
    $assigned_category = absint(get_user_meta($user_id, 'assigned_category', true));
    if ($assigned_category > 0) {
        $terms = wp_get_post_terms($item_id, 'ticket_categories', array('fields' => 'ids'));
        if (is_wp_error($terms)) {
            return $terms;
        }
        $terms = array_map('intval', $terms);
        if (in_array($assigned_category, $terms, true)) {
            return true;
        }
    }
    // 2. Comprobar asignación legacy de ACF.
    $legacy_staff_id = get_field('assigned_staff', $item_id);
    // ACF puede devolver un ID, un objeto o un array.
    if (is_object($legacy_staff_id)) {
        $legacy_staff_id = isset($legacy_staff_id->ID) ? $legacy_staff_id->ID : 0;
    } elseif (is_array($legacy_staff_id)) {
        $legacy_staff_id = isset($legacy_staff_id['ID']) ? $legacy_staff_id['ID'] : 0;
    }
    if (absint($legacy_staff_id) === $user_id) {
        return true;
    }
    // 3. Comprobar cualquier asignación propia de RCU Core.
    if (class_exists('RCU_Core_Assignments') && method_exists('RCU_Core_Assignments', 'get_for_ticket')) {
        $assignments = RCU_Core_Assignments::get_for_ticket($item_id);
        if (is_wp_error($assignments)) {
            return $assignments;
        }
        foreach ($assignments as $assignment) {
            if (isset($assignment->staff_user_id) && absint($assignment->staff_user_id) === $user_id) {
                return true;
            }
        }
    }
    return false;
}
//filtrar por categoria de la orden y estado ruta 2
function get_my_order_items(WP_REST_Request $request) {
    //Usuario actual
    $current_user = wp_get_current_user();
    //Estado opcional para filtrar 
    $status = $request->get_param('status');
    //Argumentos pra recuperar los items
    $args = array (
        'post_type' => 'ticket_order_item',
        'post_status' => 'publish',
        'posts_per_page' => -1,
        'orderby' => 'date',
        'order' => 'DESC',
    );
    //Filtrar por estado
    if (!empty($status)) {
        $args['meta_key'] = 'status';
        $args['meta_value'] = sanitize_text_field($status);
    }
    //Obtener items
    $items = get_posts($args);
    //Array final
    $data = array();
    //Recorrer los items
    foreach ($items as $item) {
        // Comprobar si el usuario puede consultar este Item.
        $can_view = ticketera_user_can_view_order_item($item->ID, $current_user->ID);
        if (is_wp_error($can_view)) {
            return $can_view;
        }
        if (!$can_view) {
            continue;
        }
        //Orden asociada
        $order_id = (int) get_field('order_id', $item->ID);
        $order = get_post($order_id);
        // Staff asignado mediante el campo ACF legacy.
        $assigned_staff_id = get_field('assigned_staff', $item->ID);
        if (is_object($assigned_staff_id)) {
            $assigned_staff_id = isset($assigned_staff_id->ID) ? $assigned_staff_id->ID : 0;
        } elseif (is_array($assigned_staff_id)) {
            $assigned_staff_id = isset($assigned_staff_id['ID']) ? $assigned_staff_id['ID'] : 0;
        }
        $assigned_staff_id = absint($assigned_staff_id);
        // Inicializar correctamente el nombre del staff.
        $assigned_staff_name = null;
        $assigned_staff_user = $assigned_staff_id ? get_user_by('id', $assigned_staff_id) : false;
        if ($assigned_staff_user) {
            $assigned_staff_name = trim($assigned_staff_user->first_name . ' ' . $assigned_staff_user->last_name);
            if ($assigned_staff_name === '') {
                $assigned_staff_name = $assigned_staff_user->display_name;
            }
        }
        //Fechas y horas
        $assigned_at = get_field('assigned_at', $item->ID);
        $resolved_at = get_field('resolved_at', $item->ID);
        $cancelled_at = get_field('cancelled_at', $item->ID);
        //Solución aplicada
        $solution = get_field('solution', $item->ID);
        //Convertir campos vacios de afc en null
        $assigned_at = !empty($assigned_at) ? (string) $assigned_at : null;
        $resolved_at = !empty($resolved_at) ? (string) $resolved_at : null;
        $cancelled_at = !empty($cancelled_at) ? (string) $cancelled_at : null;
        $solution = !empty($solution) ? (string) $solution : null;
        // Obtener las asignaciones registradas en RCU Core
        $assignments = ticketera_get_item_assignments_for_api($item->ID);
        if (is_wp_error($assignments)) {
            return $assignments;
        }
        // Comprobar si el usuario actual tiene una asignación activa o aceptada.
        $is_assigned_to_current_user = false;
        foreach ($assignments as $assignment) {
            if (!empty($assignment['is_assigned_to_current_user']) && isset($assignment['assignment_status']) && in_array($assignment['assignment_status'], array('active', 'accepted'), true)) {
                $is_assigned_to_current_user = true;
                break;
            }
        }
        //Agregar item
        $data[] = array(
            'id' => $item->ID,
            'name' =>  $item->post_title,
            'quantity' => (int) get_field('quantity', $item->ID),
            'priority' => get_field('priority', $item->ID),
            'status' => get_field('status', $item->ID),
            //Informacion del staff
            'assigned_staff' => $assigned_staff_id ?: null,
            'assigned_staff_name' => $assigned_staff_name,
            'is_assigned_to_current_user' => $is_assigned_to_current_user,
            //Asignaciones de RCU Core
            'assignments' => $assignments,
            //Fechas y horas
            'assigned_at' => $assigned_at,
            'resolved_at' => $resolved_at,
            'cancelled_at' => $cancelled_at,
            'solution' => $solution,
            //Descripción
            'description' => get_field('description', $item->ID),
            //Imagenes
            'images' => ticketera_get_item_images($item->ID),
            //Orden
            'order' => array(
                'id' => $order_id,
                'client_name' => $order ? get_field('name', $order_id) : '',
                'client_office'=> $order ? get_field('office', $order_id) : '',
                'client_email' => ($order && ticketera_can_view_client_contact()) ? (string) get_field('email', $order_id) : '',
                'client_phone' => ($order && ticketera_can_view_client_contact()) ? (string) get_field('phone', $order_id) : '',
                'description' => $order ? get_field('description', $order_id) : '',
            ),
            //Categorias
            'debug_categories' => wp_get_post_terms($item->ID, 'ticket_categories', array('fields' => 'names')),
        );
    }
    //Devolver respuesta JSON
    return new WP_REST_Response($data);
}
//Buscar globalmente items por ID de item o ID de orden
function search_order_items(WP_REST_Request $request) {
    $current_user = wp_get_current_user();
    $id = absint($request->get_param('id'));
    if (!$id) {
        return new WP_Error('invalid_id', 'ID no valido', array('status' => 400));
    }
    //Determinar si el id es item u orden
    $item_ids = array();
    $item = get_post($id);
    //Caso 1: El ID corresponde directamente a un item
    if ($item && $item->post_type === 'ticket_order_item' && $item->post_status === 'publish') {
        $item_ids[] = $item->ID;
    } else {
        //Caso 2: El ID corresponde a una orden
        $order = get_post($id);
        if ($order && $order->post_type === 'ticket_order' && $order->post_status === 'publish') {
            $order_items = get_posts(array(
                'post_type' => 'ticket_order_item',
                'post_status' => 'publish',
                'posts_per_page' => -1,
                'meta_key' => 'order_id',
                'meta_value' => $id,
            ));
            foreach ($order_items as $order_item) {
                $item_ids[] = $order_item->ID;
            }
        }
    }
    //Si no encontramos nada
    if (empty($item_ids)) {
        return new WP_REST_Response(array());
    }
    //Construimos la respuesta
    $data = array();
    foreach ($item_ids as $item_id) {
        // Verificar si el usuario puede consultar el Item.
        $can_view = ticketera_user_can_view_order_item($item_id, $current_user->ID);
        if (is_wp_error($can_view)) {
            return $can_view;
        }
        if (!$can_view) {
            continue;
        }
        $item_post = get_post($item_id);
        if (!$item_post) {
            continue;
        }
        //Orden padre
        $order_id = (int) get_field('order_id', $item_id);
        $order = get_post($order_id);
        // Staff asignado mediante el campo ACF legacy.
        $assigned_staff_id = get_field('assigned_staff', $item_id);
        if (is_object($assigned_staff_id)) {
            $assigned_staff_id = isset($assigned_staff_id->ID) ? $assigned_staff_id->ID : 0;
        } elseif (is_array($assigned_staff_id)) {
            $assigned_staff_id = isset($assigned_staff_id['ID']) ? $assigned_staff_id['ID'] : 0;
        }
        $assigned_staff_id = absint($assigned_staff_id);
        $assigned_staff_name = null;
        $assigned_staff_user = $assigned_staff_id ? get_user_by('id', $assigned_staff_id) : false;
        if ($assigned_staff_user) {
            $assigned_staff_name = trim($assigned_staff_user->first_name . ' ' . $assigned_staff_user->last_name);
            if ($assigned_staff_name === '') {
                $assigned_staff_name = $assigned_staff_user->display_name;
            }
        }
        //Fechas
        $assigned_at = get_field('assigned_at', $item_id);
        $resolved_at = get_field('resolved_at', $item_id);
        $cancelled_at = get_field('cancelled_at', $item_id);
        $solution = get_field('solution', $item_id);
        $assigned_at = !empty($assigned_at) ? (string) $assigned_at : null;
        $resolved_at = !empty($resolved_at) ? (string) $resolved_at : null;
        $cancelled_at = !empty($cancelled_at) ? (string) $cancelled_at : null;
        $solution = !empty($solution) ? (string) $solution : null;
        $assignments = ticketera_get_item_assignments_for_api($item_id);
        if (is_wp_error($assignments)) {
            return $assignments;
        }
        // Comprobar si el usuario actual tiene una asignación vigente.
        $is_assigned_to_current_user = false;
        foreach ($assignments as $assignment) {
            if (!empty($assignment['is_assigned_to_current_user']) && isset($assignment['assignment_status']) && in_array($assignment['assignment_status'], array('active', 'accepted'), true)) {
                $is_assigned_to_current_user = true;
                break;
            }
        }
        //Respuesta del item
        $data[] = array(
            'id' => $item_id,
            'name' => $item_post->post_title,
            'quantity' => (int) get_field( 'quantity', $item_id),
            'priority' => get_field('priority', $item_id),
            'status' => get_field('status', $item_id),
            'assigned_staff' => !empty($assigned_staff_id) ? (int) $assigned_staff_id : null,
            'assigned_staff_name' => $assigned_staff_name,
            'is_assigned_to_current_user' => $is_assigned_to_current_user,
            'assigned_at' => $assigned_at,
            'resolved_at' => $resolved_at,
            'cancelled_at' => $cancelled_at,
            'solution' => $solution,
            'description' => get_field('description', $item_id),
            'images' => ticketera_get_item_images($item_id),
            'order' => array(
                'id' => $order_id,
                'client_name' => $order ? get_field('name', $order_id) : '',
                'client_office' => $order ? get_field('office', $order_id) : '',
                'client_email' => ($order && ticketera_can_view_client_contact()) ? (string) get_field('email', $order_id) : '',
                'client_phone' => ($order && ticketera_can_view_client_contact()) ? (string) get_field('phone', $order_id) : '',
                'description' => $order ? get_field('description', $order_id) : '',
            ),
            'assignments' => $assignments,
        );
    }
    return new WP_REST_Response($data);
}
//Asignar un item al staff actual
function assign_order_item(WP_REST_Request $request) {
    global $wpdb;
    $item_id = (int) $request->get_param('id');
    //Verificar que el item exista
    if ($item_id <= 0 || get_post_type($item_id) != 'ticket_order_item') {
        return new WP_Error('item_not_found', 'Item no encontrado', array('status' => 404));
    }
    //Usuario actual
    $current_user = wp_get_current_user();
    if(!$current_user || !$current_user->ID) {
        return new WP_Error('not_logged_in', 'Usuario no autenticado', array('status' => 401));
    }
    //Administrador
    $is_admin = current_user_can('manage_options');
    // Los técnicos realizan la autoasignación mediante RCU Core.
    if (!$is_admin) {
        if (!class_exists('RCU_Core_Assignments')) {
            return new WP_Error('rcu_core_unavailable', 'El módulo RCU Core no está disponible.', array('status' => 500));
        }
        // Ejecutar el proceso centralizado de autoasignación.
        $assignment_id = RCU_Core_Assignments::self_assign($item_id);
        if (is_wp_error($assignment_id)) {
            return $assignment_id;
        }
        // Recuperar los datos sincronizados.
        $assigned_at = get_field('assigned_at', $item_id, false);
        $assigned_category = get_user_meta($current_user->ID, 'assigned_category', true);
        return new WP_REST_Response(
            array(
                'message' => 'Item asignado correctamente',
                'item_id' => $item_id,
                'assignment_id' => (int) $assignment_id,
                'status' => 'assigned',
                'assigned_staff' => (int) $current_user->ID,
                'assigned_staff_name' => $current_user->display_name,
                'assigned_category' => $assigned_category ? (int) $assigned_category : null,
                'assigned_at' => $assigned_at, 
            ), 200
        );
    }
    // Obtener la categoría del usuario actual.
    // En este punto solamente continúa el administrador.
    $assigned_category = get_user_meta($current_user->ID, 'assigned_category', true);
    //Crear bloqueo exclusivo para este item
    $lock_name = 'ticket_assign_' . md5(get_current_blog_id() . '_' . $item_id);
    $lock_acquired = false;
    $transaction_started = false;
    try {
        $lock_result = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, %d)', $lock_name, 5));
        if ((string) $lock_result !== '1') {
            return new WP_Error('assignment_locked', 'El item está siendo procesado. Inténtalo nuevamente.', array('status' => 503));
        }
        $lock_acquired = true;
        // Obtener y validar la orden asociada al Item.
        $order_id = (int) get_field('order_id', $item_id, false);
        if ($order_id <= 0 || get_post_type($order_id) !== 'ticket_order') {
            return new WP_Error('order_not_found', 'No se encontró una orden válida asociada al Item.', array('status' => 404));
        }

        // Iniciar la transacción.
        if ($wpdb->query('START TRANSACTION') === false) {
            return new WP_Error('assignment_transaction_start_failed', 'No se pudo iniciar la operación de asignación.', array('status' => 500));
        }
        $transaction_started = true;
        // Función local para revertir cambios y limpiar cachés.
        $rollback = function($code, $message, $http_status = 500) use ($wpdb, $item_id, $order_id, &$transaction_started) {
            if ($transaction_started) {
                $wpdb->query('ROLLBACK');
                $transaction_started = false;
            }
            clean_post_cache($item_id);
            clean_post_cache($order_id);
            return new WP_Error($code, $message, array('status' => $http_status));
        };
        // Bloquear primero la orden.
        $locked_order = $wpdb->get_var(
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
        if (!$locked_order) {
            return $rollback('order_not_found', 'La orden asociada ya no existe.', 404);
        }
        // Bloquear después el Item.
        $locked_item = $wpdb->get_var(
            $wpdb->prepare(
                "SELECT ID
                 FROM {$wpdb->posts}
                 WHERE ID = %d
                   AND post_type = %s
                 FOR UPDATE",
                $item_id,
                'ticket_order_item'
            )
        );
        if (!$locked_item) {
            return $rollback('item_not_found', 'El Item ya no existe.', 404);
        }
        // Limpiar la caché después de obtener ambos bloqueos.
        clean_post_cache($item_id);
        // Verificar que el Item siga perteneciendo a la misma orden.
        $current_order_id = (int) get_field('order_id', $item_id, false);
        if ($current_order_id !== $order_id) {
            return $rollback('order_changed', 'La orden asociada al Item cambió durante la operación.', 409);
        }
        // Revalidar que el Item continúe pendiente.
        $current_status = get_field('status', $item_id, false);
        if ($current_status !== 'pending') {
            return $rollback('invalid_status', 'Solo se pueden asignar Items que estén pendientes.', 409);
        }
        // Revalidar que no tenga un técnico legacy asignado.
        $assigned_staff = get_field('assigned_staff', $item_id, false);
        if (!empty($assigned_staff)) {
            return $rollback('already_assigned', 'Este Item ya está asignado a otro técnico.', 409);
        }
        // Preparar los nuevos valores.
        $assigned_staff_id = (int) $current_user->ID;
        $assigned_at = current_time('mysql');
        // Actualizar los campos antiguos para mantener compatibilidad.
        update_field('assigned_staff', $assigned_staff_id, $item_id);
        update_field('assigned_at', $assigned_at, $item_id);
        update_field('status', 'assigned', $item_id);
        // Verificar que los valores se hayan guardado correctamente.
        $saved_staff = get_field('assigned_staff', $item_id, false);
        $saved_date = get_field('assigned_at', $item_id, false);
        $saved_status = get_field('status', $item_id, false);
        $data_saved = ((int) $saved_staff === $assigned_staff_id && (string) $saved_date === (string) $assigned_at && $saved_status === 'assigned');
        if (!$data_saved) {
            return $rollback('assignment_save_failed', 'No se pudieron guardar correctamente los datos de asignación.', 500);
        }
        // Comprobar que el recálculo esté disponible.
        if (!function_exists('ticketera_recalculate_order_status')) {
            return $rollback('order_recalculation_unavailable', 'No está disponible la función para actualizar el estado de la orden.', 500);
        }
        // Recalcular la orden dentro de la misma transacción.
        $order_result = ticketera_recalculate_order_status($order_id);
        if (!is_array($order_result) || !empty($order_result['error']) || !isset($order_result['expected_status']) || !isset($order_result['new_status']) || $order_result['new_status'] !== $order_result['expected_status']) {
            return $rollback('order_recalculation_failed', 'No se pudo actualizar correctamente el estado de la orden.', 500);
        }
        // Confirmar la transacción.
        if ($wpdb->query('COMMIT') === false) {
            $wpdb->query('ROLLBACK');
            $transaction_started = false;
            clean_post_cache($item_id);
            clean_post_cache($order_id);
            return new WP_Error( 'assignment_transaction_commit_failed', 'No se pudo confirmar la asignación.', array('status' => 500));
        }
        $transaction_started = false;
        // Invalidar las cachés después de confirmar los cambios.
        clean_post_cache($item_id);
        clean_post_cache($order_id);
        // Respuesta exitosa.
        return new WP_REST_Response(
            array(
                'message' => 'Item asignado correctamente',
                'item_id' => $item_id,
                'status' => 'assigned',
                'assigned_staff' => $assigned_staff_id,
                'assigned_staff_name' => $current_user->display_name,
                'assigned_category' => $assigned_category ? (int) $assigned_category : null,
                'assigned_at' => $assigned_at,
            ),
            200
        );
    } catch (Throwable $e) {
        // Revertir la transacción si ocurrió un error inesperado.
        if ($transaction_started) {
            $wpdb->query('ROLLBACK');
            $transaction_started = false;
        }
        clean_post_cache($item_id);
        if (isset($order_id) && $order_id > 0) {
            clean_post_cache($order_id);
        }
        // Registrar el error sin exponer detalles internos al usuario.
        error_log('Error al asignar item ' . $item_id . ': ' . $e->getMessage());
        return new WP_Error('assignment_internal_error', 'Ocurrió un error interno al asignar el item.', array('status' => 500));
    } finally {
        //Liberar el bloqueo, incluso si ocurre un error
        if ($lock_acquired) {
            $wpdb->get_var($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
        }
    }
}
//Obtener el área del staff actual
function get_my_staff_area(WP_REST_Request $request) {
    //Usuario actual
    $current_user = wp_get_current_user();
    //verificar usuario
    if (!$current_user || !$current_user->ID) {
        return new WP_Error('not_logged_in', 'Usuario no autenticado', array('status' => 401));
    }
    //Obtener categoría/área asignada al usuario
    $assigned_category = get_user_meta($current_user->ID,'assigned_category', true);
    //Si no tiene área asignada
    if (empty($assigned_category)) {
        return new WP_REST_Response(array('assigned_category' => null, 'assigned_category_name' => 'Sin área asignada',), 200);
    }
    //Convertir a entero
    $assigned_category = (int) $assigned_category;
    //Buscar término de la taxonomía
    $category = get_term($assigned_category, 'ticket_categories');
    //Verificar que la categorá exista
    if (!$category || is_wp_error($category)) {
        return WP_REST_Response( array('assigned_category' => $assigned_category, 'assigned_category_name' => 'Área no encontrada', ), 200);
    }
    //Devolver informacion del área
    return new WP_REST_Response(array('assigned_category' => $assigned_category, 'assigned_category_name' => $category->name, ), 200);
}
// Actualiza el estado global de un Item y coordina sus asignaciones RCU Core.
function update_order_item_status(WP_REST_Request $request) {
    global $wpdb;
    $item_id = absint($request->get_param('id'));
    $body = $request->get_json_params();
    if ($item_id <= 0 || get_post_type($item_id) !== 'ticket_order_item') {
        return new WP_Error('item_not_found', 'Item no encontrado', array('status' => 404));
    }
    if (!is_array($body) || !isset($body['status'])) {
        return new WP_Error('missing_status', 'El campo status es obligatorio', array('status' => 400));
    }
    $status = sanitize_key($body['status']);
    $allowed_statuses = array('pending', 'assigned', 'in_progress', 'resolved', 'closed', 'cancelled');
    if (!in_array($status, $allowed_statuses, true)) {
        return new WP_Error('invalid_status', 'El estado indicado no es válido', array('status' => 400));
    }
    $current_user = wp_get_current_user();
    $is_admin = in_array('administrator', (array) $current_user->roles, true);
    $is_staff = in_array('freshcoffee_staff', (array) $current_user->roles, true);
    if (!$is_admin && !$is_staff) {
        return new WP_Error('rest_forbidden', 'No tienes permiso para modificar este ítem.', array('status' => 403));
    }
    $solution = '';
    if ($status === 'closed') {
        $solution = isset($body['solution']) ? sanitize_textarea_field($body['solution']) : '';
        if (trim($solution) === '') {
            return new WP_Error('missing_solution', 'Debes ingresar la solución aplicada antes de cerrar el item', array('status' => 400));
        }
    }
    // La comprobación previa permite responder pronto; se repetirá después del bloqueo.
    if (!$is_admin && !ticketera_user_can_access_order_item($item_id, $current_user->ID, true)) {
        return new WP_Error('forbidden', 'No tienes una asignación activa o aceptada para modificar este item.', array('status' => 403));
    }
    // Obtener y validar la orden antes de iniciar la transacción.
    $order_id = (int) get_field('order_id', $item_id, false);
    if ($order_id <= 0 || get_post_type($order_id) !== 'ticket_order') {
        return new WP_Error('order_not_found', 'No se encontró la orden asociada al item.', array('status' => 404));
    }
    // Iniciar una única transacción para Item, asignaciones, eventos y orden.
    if ($wpdb->query('START TRANSACTION') === false) {
        return new WP_Error('item_transaction_start_failed', 'No se pudo iniciar la operación.', array('status' => 500));
    }
    $rollback = function($code, $message, $http_status = 500) use ($wpdb, $item_id, &$order_id) {
        $wpdb->query('ROLLBACK');
        clean_post_cache($item_id);
        wp_cache_delete($item_id, 'post_meta');
        if ($order_id > 0) {
            clean_post_cache($order_id);
            wp_cache_delete($order_id, 'post_meta');
        }
        return new WP_Error($code, $message, array('status' => $http_status));
    };
    // Bloquear primero la orden para serializar las operaciones que afectan a cualquiera de sus Items.
    $locked_order = $wpdb->get_var(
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
    if (!$locked_order) {
        return $rollback('order_not_found', 'La orden asociada ya no existe.', 404);
    }
    // Bloquear después el Item.
    $locked_item = $wpdb->get_var(
        $wpdb->prepare(
            "SELECT ID
            FROM {$wpdb->posts}
            WHERE ID = %d
            AND post_type = %s
            FOR UPDATE",
            $item_id,
            'ticket_order_item'
        )
    );
    if (!$locked_item) {
        return $rollback('item_not_found', 'El Item ya no existe.', 404);
    }
    // Limpiar la caché después de obtener ambos bloqueos.
    clean_post_cache($item_id);
    // Comprobar que el Item siga perteneciendo a la misma orden.
    $current_order_id = (int) get_field('order_id', $item_id, false);
    if ($current_order_id !== $order_id) {
        return $rollback('order_changed', 'La orden asociada al Item cambió durante la operación.', 409);
    }
    // Revalidar el estado global dentro de los bloqueos.
    $current_item_status = (string) get_field('status', $item_id, false);
    if (in_array($current_item_status, array('closed', 'cancelled'), true)) {
        return $rollback('terminal_status', 'El item ya está en un estado final (' . ($current_item_status === 'closed' ? 'cerrado' : 'cancelado') . ') y no puede cambiar de estado.', 409);
    }
    // Revalidar permisos dentro de los bloqueos para evitar
    // carreras con un retiro de asignación.
    if (!$is_admin && !ticketera_user_can_access_order_item($item_id, $current_user->ID, true)) {
        return $rollback('forbidden', 'Tu asignación ya no está activa o aceptada.', 403);
    }
    $now = current_time('mysql');
    // Actualizar metadatos auxiliares antes del estado global; todo permanece dentro de la transacción.
    if ($status === 'cancelled') {
        $cancelled_message = 'El item se cancelo';
        update_field('cancelled_at', $now, $item_id);
        update_field('resolved_at', $now, $item_id);
        update_field('solution', $cancelled_message, $item_id);
        if (get_field('cancelled_at', $item_id, false) !== $now || get_field('resolved_at', $item_id, false) !== $now || get_field('solution', $item_id, false) !== $cancelled_message) {
            return $rollback('item_metadata_update_failed', 'No se pudieron guardar los datos de cancelación.', 500);
        }
    }
    if ($status === 'resolved') {
        $resolved_at = get_field('resolved_at', $item_id, false);
        if (empty($resolved_at)) {
            update_field('resolved_at', $now, $item_id);
            if (get_field('resolved_at', $item_id, false) !== $now) {
                return $rollback('item_metadata_update_failed', 'No se pudo guardar la fecha de resolución.', 500);
            }
        }
    }
    if ($status === 'closed') {
        update_field('solution', $solution, $item_id);
        if (get_field('solution', $item_id, false) !== $solution) {
            return $rollback('item_solution_update_failed', 'No se pudo guardar la solución del Item.', 500);
        }
    }
    update_field('status', $status, $item_id);
    if (get_field('status', $item_id, false) !== $status) {
        return $rollback('item_status_update_failed', 'No se pudo guardar el estado del item.', 500);
    }
    // Al llegar a un estado terminal, finalizar todas las asignaciones aún activas o aceptadas.
    $assignment_changes = array();
    if (in_array($status, array('closed', 'cancelled'), true)) {
        if (!class_exists('RCU_Core_Assignments')) {
            return $rollback('rcu_assignments_unavailable', 'No está disponible el módulo de asignaciones RCU Core.', 500);
        }
        $assignment_changes = RCU_Core_Assignments::finalize_for_terminal_ticket($item_id, $status);
        if (is_wp_error($assignment_changes)) {
            return $rollback($assignment_changes->get_error_code(), $assignment_changes->get_error_message(), 500);
        }
    }
    // Recalcular y verificar la orden antes de confirmar la transacción.
    $recalculation = ticketera_recalculate_order_status($order_id);
    if (!is_array($recalculation) || !empty($recalculation['error']) || !array_key_exists('expected_status', $recalculation) || !array_key_exists('new_status', $recalculation) || $recalculation['new_status'] !== $recalculation['expected_status']) {
        return $rollback('order_recalculation_failed', 'No se pudo recalcular correctamente el estado de la orden.', 500);
    }
    if ($wpdb->query('COMMIT') === false) {
        $wpdb->query('ROLLBACK');
        clean_post_cache($item_id);
        wp_cache_delete($item_id, 'post_meta');
        clean_post_cache($order_id);
        wp_cache_delete($order_id, 'post_meta');
        return new WP_Error('item_transaction_commit_failed', 'No se pudo confirmar la operación.', array('status' => 500));
    }
    // Invalidar cachés solo después de que los cambios hayan quedado confirmados.
    clean_post_cache($item_id);
    wp_cache_delete($item_id, 'post_meta');
    clean_post_cache($order_id);
    wp_cache_delete($order_id, 'post_meta');
    // Notificar cambios de asignación después del COMMIT.
    foreach ($assignment_changes as $change) {
        do_action('rcu_core_assignment_status_changed', (int) $change['assignment_id'], $change['from_status'], $change['to_status']);
    }
    return new WP_REST_Response(
        array(
            'message' => 'Estado del item actualizado',
            'item_id' => $item_id,
            'item_status' => $status,
            'order_id' => $order_id,
            'previous_order_status' => isset($recalculation['previous_status']) ? $recalculation['previous_status'] : null,
            'new_order_status' => $recalculation['new_status'],
            'order_updated' => isset($recalculation['order_updated']) ? $recalculation['order_updated'] : false,
            'item_statuses' => isset($recalculation['item_statuses']) ? $recalculation['item_statuses'] : array(),
            'finalized_assignments' => $assignment_changes,
            'solution' => get_field('solution', $item_id),
        ),
        200
    );
}
//Recuperar el estado de la orden
function get_orders_by_status(WP_REST_Request $request) {
    $status = sanitize_text_field((string) $request->get_param('status'));
    $per_page = absint($request->get_param('per_page'));
    if ($status === '') {
        return new WP_Error('invalid_status', 'Estado de orden no válido', array('status' => 400));
    }
    if ($per_page <= 0) {
        $per_page = 100;
    }
    $allowed_statuses = array(
        'pending',
        'assigned',
        'in_progress',
        'resolved',
        'closed',
        'cancelled',
        'all',
        'finished'
    );
    if (!in_array($status, $allowed_statuses, true)) {
        return new WP_Error('invalid_status', 'El estado indicado no es válido', array('status' => 400));
    }
    $args = array(
        'post_type' => 'ticket_order',
        'post_status' => 'publish',
        'posts_per_page' => $per_page,
        'orderby' => 'modified',
        'order' => 'DESC'
    );
    //Mostrar solo órdenes cerradas o canceladas.
    if ($status === 'finished') {
        $args['meta_query'] = array(
            array(
                'key'     => 'status',
                'value'   => array('closed', 'cancelled', 'completed'),
                'compare' => 'IN'
            )
        );
    } elseif ($status !== 'all') {
        //Filtrar por el estado solicitado.
        $args['meta_key']   = 'status';
        $args['meta_value'] = $status;
    }
    //Obtener órdenes.
    $orders = get_posts($args);
    $data = array();
    $is_admin = current_user_can('manage_options');
    foreach ($orders as $order) {
        $item_posts = get_posts(array(
            'post_type'      => 'ticket_order_item',
            'post_status'    => 'publish',
            'posts_per_page' => -1,
            'meta_key'       => 'order_id',
            'meta_value'     => $order->ID,
            'orderby'        => 'date',
            'order'          => 'ASC'
        ));
        // Los técnicos solo pueden consultar los Items autorizados.
        if (!$is_admin) {
            $visible_item_posts = array();
            foreach ($item_posts as $item_post) {
                $can_view = ticketera_user_can_view_order_item($item_post->ID, get_current_user_id());
                if (is_wp_error($can_view)) {
                    return $can_view;
                }
                if ($can_view) {
                    $visible_item_posts[] = $item_post;
                }
            }
            $item_posts = $visible_item_posts;
            // No devolver órdenes sin ningún Item visible para el técnico.
            if (empty($item_posts)) {
                continue;
            }
        }
        $items = array_map(function($item) {
            $assigned_staff_id = get_field('assigned_staff', $item->ID);
            if (is_object($assigned_staff_id)) {
                $assigned_staff_id = isset($assigned_staff_id->ID) ? $assigned_staff_id->ID : 0;
            } elseif (is_array($assigned_staff_id)) {
                $assigned_staff_id = isset($assigned_staff_id['ID']) ? $assigned_staff_id['ID'] : 0;
            }
            $assigned_staff_id = absint($assigned_staff_id);
            $staff = $assigned_staff_id ? get_user_by('id', $assigned_staff_id) : false;
            $staff_name = null;
            if ($staff) {
                $staff_name = trim(
                    $staff->first_name . ' ' . $staff->last_name
                );

                if ($staff_name === '') {
                    $staff_name = $staff->display_name;
                }
            }
            $assigned_at = get_field('assigned_at', $item->ID);
            $resolved_at = get_field('resolved_at', $item->ID);
            $cancelled_at = get_field('cancelled_at', $item->ID);
            $solution = get_field('solution', $item->ID);
            $assignments = ticketera_get_item_assignments_for_api($item->ID);
            if (is_wp_error($assignments)) {
                return $assignments;
            }
            return array(
                'id' => $item->ID,
                'name' => $item->post_title,
                'quantity' => (int) get_field('quantity', $item->ID),
                'priority' => (string) (get_field('priority', $item->ID) ?: 'Normal'),
                'status' => get_field('status', $item->ID),
                'description' => get_field('description', $item->ID),
                'assigned_at' => !empty($assigned_at) ? (string) $assigned_at : null,
                'resolved_at' => !empty($resolved_at) ? (string) $resolved_at : null,
                'cancelled_at' => !empty($cancelled_at) ? (string) $cancelled_at : null,
                'solution' => !empty($solution) ? (string) $solution : null,
                'images' => ticketera_get_item_images($item->ID),
                'assigned_staff' => $assigned_staff_id ?: null,
                'assigned_staff_name' => $staff_name,
                'assignments' => $assignments,
            );
        }, $item_posts);
        foreach ($items as $item_data) {
            if (is_wp_error($item_data)) {
                return $item_data;
            }
        }
        $data[] = array(
            'id' => $order->ID,
            'title' => $order->post_title,
            'contents' => $order->post_content,
            'status' => get_field('status', $order->ID),
            'total' => $is_admin ? (int) get_field('total', $order->ID) : array_sum(array_map(function($item) {
                return (int) $item['quantity'];
            }, $items)),
            'name' => get_field('name', $order->ID),
            'office' => get_field('office', $order->ID),
            'email' => ticketera_can_view_client_contact() ? (string) get_field('email', $order->ID) : '',
            'phone' => ticketera_can_view_client_contact() ? (string) get_field('phone', $order->ID) : '',
            'items' => $items
        );
    }
    return new WP_REST_Response($data, 200);
}
//Buscar globalmente una orden por ID de orden o ID de item
function search_orders(WP_REST_Request $request) {
    $id = absint($request->get_param('id'));
    if (!$id) {
        return new WP_Error('invalid_id', 'ID no válido', array('status' => 400));
    }
    $user = wp_get_current_user();
    if (!$user || !$user->exists()) {
        return new WP_Error('rest_not_logged_in', 'Usuario no autenticado', array('status' => 401));
    }
    $is_admin = current_user_can('manage_options');
    if (!$is_admin) {
        if (!in_array('freshcoffee_staff', (array) $user->roles, true)) {
            return new WP_Error('rest_forbidden', 'No tienes permiso para buscar órdenes', array('status' => 403));
        }
    }
    //Determinar si el id es orden o item
    $order_id = 0;
    $requested_item_id = 0;
    $post = get_post($id);
    //ID corresponde a una orden
    if ($post && $post->post_type === 'ticket_order' && $post->post_status === 'publish') {
        $order_id = $post->ID;
        //ID corresponde a un item
    } elseif ($post && $post->post_type === 'ticket_order_item' && $post->post_status === 'publish') {
        $order_id = (int) get_field('order_id', $post->ID);
        $requested_item_id = $post->ID;
    }
    //No encontramos orden
    if (!$order_id) {
        return new WP_REST_Response(array(), 200);
    }
    $order = get_post($order_id);
    if (!$order || $order->post_type !== 'ticket_order' || $order->post_status !== 'publish') {
        return new WP_REST_Response(array(), 200);
    }
    //Obtener los items publicados de la orden
    $item_posts = get_posts(array(
        'post_type' => 'ticket_order_item',
        'post_status' => 'publish',
        'posts_per_page' => -1,
        'meta_key' => 'order_id',
        'meta_value' => $order_id,
        'orderby' =>'ID',
        'order' => 'ASC',
    ));
    $items = array();
    $visible_total = 0;
    foreach ($item_posts as $item) {
        //Si se buscó directamente un ítem, no mostrar los demás
        if($requested_item_id > 0 && (int) $item->ID !== $requested_item_id) {
            continue;
        }
        // Verificar si el usuario puede consultar este Item.
        $can_view = ticketera_user_can_view_order_item($item->ID, $user->ID);
        if (is_wp_error($can_view)) {
            return $can_view;
        }
        if (!$can_view) {
            continue;
        }
        // Staff asignado mediante el campo ACF legacy.
        $assigned_staff_id = get_field('assigned_staff', $item->ID);
        if (is_object($assigned_staff_id)) {
            $assigned_staff_id = isset($assigned_staff_id->ID) ? $assigned_staff_id->ID : 0;
        } elseif (is_array($assigned_staff_id)) {
            $assigned_staff_id = isset($assigned_staff_id['ID']) ? $assigned_staff_id['ID'] : 0;
        }
        $assigned_staff_id = absint($assigned_staff_id);
        $assigned_staff_user = $assigned_staff_id ? get_user_by('id', $assigned_staff_id) : false;
        $assigned_staff_name = null;
        if ($assigned_staff_user) {
            $assigned_staff_name = trim($assigned_staff_user->first_name . ' ' . $assigned_staff_user->last_name);
            if ($assigned_staff_name === '') {
                $assigned_staff_name = $assigned_staff_user->display_name;
            }
        }
        $assigned_at = get_field('assigned_at', $item->ID);
        $resolved_at = get_field('resolved_at', $item->ID);
        $cancelled_at = get_field('cancelled_at', $item->ID);
        $solution = get_field('solution', $item->ID);
        $quantity = (int) get_field('quantity', $item->ID);
        $visible_total += $quantity;
        $assignments = ticketera_get_item_assignments_for_api($item->ID);
        if (is_wp_error($assignments)) {
            return $assignments;
        }
        // Comprobar si el usuario actual tiene una asignación vigente.
        $is_assigned_to_current_user = false;
        foreach ($assignments as $assignment) {
            if (!empty($assignment['is_assigned_to_current_user']) && isset($assignment['assignment_status']) && in_array($assignment['assignment_status'], array('active', 'accepted'), true)) {
                $is_assigned_to_current_user = true;
                break;
            }
        }
        $items[] = array(
            'id' => $item->ID,
            'name' => $item->post_title,
            'quantity' => $quantity,
            'status' => get_field('status', $item->ID),
            'description' => get_field('description', $item->ID),
            'assigned_at' => !empty($assigned_at) ? (string) $assigned_at : null,
            'resolved_at' => !empty($resolved_at) ? (string) $resolved_at : null,
            'cancelled_at' => !empty($cancelled_at) ? (string) $cancelled_at : null,
            'solution' => !empty($solution) ? (string) $solution : null,
            'images' => ticketera_get_item_images($item->ID),
            'assigned_staff' => $assigned_staff_id ?: null,
            'assigned_staff_name' => $assigned_staff_name,
            'is_assigned_to_current_user' => $is_assigned_to_current_user,
            'assignments' => $assignments,
        );
    }
    //Si el usuario buscó un ítem que no pertenece a su área, no revelar información de su orden
    if ($requested_item_id > 0 && empty($items)) {
        return new WP_REST_Response(array(), 200);
    }
    //Para busquedas por orden, no revelar órdenes sin ítems visibles.
    if (empty($items)) {
        return new WP_REST_Response(array(), 200);
    }
    $order_data = array(
        'id' => $order->ID,
        'title' => $order->post_title,
        'contents' => $order->post_content,
        'status' => get_field('status', $order_id),
        'total' => $is_admin ? (int) get_field('total', $order_id) : $visible_total,
        'name' => get_field('name', $order_id),
        'office' => get_field('office', $order_id),
        'email' => ticketera_can_view_client_contact() ? (string) get_field('email', $order_id) : '',
        'phone' => ticketera_can_view_client_contact() ? (string) get_field('phone', $order_id) : '',
        'items' => $items,
    );
    return new WP_REST_Response(array($order_data), 200);
}
// CustomPostType del Item
add_action('init', 'register_ticket_order_item_cpt');
function register_ticket_order_item_cpt() {
    register_post_type('ticket_order_item', array(
        'label' => 'Items de Orden',
        'public' => false,
        'show_ui' => true,
        'show_in_rest' => true,
        'supports' => array('title'),
        'capability_type' => array('order_item', 'order_items'),
        'map_meta_cap' => true,
        'taxonomies' => array('ticket_categories'),
    ));
}
// Funcion para recuperar imagenes
function ticketera_get_item_images($item_id) {
    $image_ids = get_post_meta($item_id, 'item_images', true);
    if (empty($image_ids) || !is_array($image_ids)) {
        return array();
    }
    $images = array();
    foreach ($image_ids as $image_id) {
        $image_id = (int) $image_id;
        if(!$image_id) {
            continue;
        }
        $source_url = wp_get_attachment_image_url($image_id, 'large');
        if(!$source_url) {
            continue;
        }
        $images[] = array(
            'id' => $image_id,
            'source_url' => $source_url,
        );
    }
    return $images;
}
function ticketera_recalculate_order_status($order_id) {
    // Validar que exista una orden válida.
    $order_id = absint($order_id);
    if ($order_id <= 0 || get_post_type($order_id) !== 'ticket_order') {
        return array(
            'order_updated' => false,
            'new_status' => null,
            'previous_status' => null,
            'item_statuses' => array(),
            'error' => 'invalid_order',
        );
    }
    // Obtener el estado actual de la orden.
    $current_order_status = get_field('status', $order_id);
    // Obtener todos los Items asociados a la orden.
    $order_items = get_posts(array(
        'post_type'      => 'ticket_order_item',
        'post_status'    => 'publish',
        'posts_per_page' => -1,
        'meta_key'       => 'order_id',
        'meta_value'     => (string) $order_id,
        'orderby'        => 'date',
        'order'          => 'ASC',
        'fields'         => 'ids',
    ));
    // No recalcular una orden sin Items.
    if (empty($order_items)) {
        return array(
            'order_updated' => false,
            'new_status' => $current_order_status,
            'previous_status' => $current_order_status,
            'item_statuses' => array(),
            'error' => 'order_without_items',
        );
    }
    // Estados permitidos para los Items.
    $allowed_item_statuses = array(
        'pending',
        'assigned',
        'in_progress',
        'resolved',
        'closed',
        'cancelled',
    );
    // Estados que representan finalización definitiva.
    $terminal_statuses = array(
        'closed',
        'cancelled',
    );
    // Orden de progresión para estados no terminales.
    $non_terminal_order = array(
        'pending',
        'assigned',
        'in_progress',
        'resolved',
    );
    $item_statuses = array();
    // Leer y validar el estado de cada Item.
    foreach ($order_items as $item_id) {
        $item_status = get_field('status', $item_id);
        // No permitir recalcular si algún Item no tiene estado válido.
        if (!is_string($item_status) || !in_array($item_status, $allowed_item_statuses, true)) {
            return array(
                'order_updated' => false,
                'new_status' => $current_order_status,
                'previous_status' => $current_order_status,
                'item_statuses' => $item_statuses,
                'error' => 'invalid_item_status',
                'invalid_item_id' => $item_id,
            );
        }
        $item_statuses[] = $item_status;
    }
    // Comprobar que todos los Items estén en estados terminales.
    $all_items_terminal = true;
    foreach ($item_statuses as $item_status) {
        if (!in_array($item_status, $terminal_statuses, true)) {
            $all_items_terminal = false;
            break;
        }
    }
    // Determinar el nuevo estado de la orden.
    if ($all_items_terminal) {
        $unique_terminal_statuses = array_unique($item_statuses);
        // Todos los Items cerrados.
        if (count($unique_terminal_statuses) === 1 && reset($unique_terminal_statuses) === 'closed') {
            $new_order_status = 'closed';
        // Todos los Items cancelados.
        } elseif (count($unique_terminal_statuses) === 1 && reset($unique_terminal_statuses) === 'cancelled') {
            $new_order_status = 'cancelled';
        // Combinación de Items cerrados y cancelados.
        } else {
            $new_order_status = 'completed';
        }
    } else {
        // Si existe algún Item no terminal, la orden tampoco puede ser terminal. Se toma el estado menos avanzado entre los Items no terminales.
        $active_statuses = array();
        foreach ($item_statuses as $item_status) {
            if (!in_array($item_status, $terminal_statuses, true)) {
                $active_statuses[] = $item_status;
            }
        }
        $new_order_status = 'pending';
        foreach ($non_terminal_order as $status) {
            if (in_array($status, $active_statuses, true)) {
                $new_order_status = $status;
                break;
            }
        }
    }
    // Actualizar únicamente si el estado cambió.
    $order_updated = false;
    if ($new_order_status !== $current_order_status) {
        $updated = update_field('status', $new_order_status, $order_id);
        // Verificar el estado realmente guardado.
        $saved_order_status = get_field('status', $order_id);
        if ($saved_order_status === $new_order_status) {
            $order_updated = true;
        }
    }
    return array(
        'order_updated' => $order_updated,
        'new_status' => get_field('status', $order_id),
        'expected_status' => $new_order_status,
        'previous_status' => $current_order_status,
        'item_statuses' => $item_statuses,
        'all_items_terminal' => $all_items_terminal,
    );
}
//Limpieza automatica de items resuletos/cancelados con más de 30 dias se ejecuta diramente mediante WP-Cron
/*
add_action('ticketera_cleanup_expired_items', 'ticketera_cleanup_expired_items');
function ticketera_cleanup_expired_items() {
    $cutoff_timestamp = current_time('timestamp') - (7 * DAY_IN_SECONDS);
    $items = get_posts(array(
        'post_type' => 'ticket_order_item',
        'post_status' => 'publish',
        'posts_per_page' => -1,
        'meta_query' => array(
            array(
                'key' => 'status',
                'value' => array('resolved', 'cancelled'),
                'compare' => 'IN'
            )
        )
    ));
    $order_ids = array();
    foreach ($items as $item) {
        $status = get_field('status', $item->ID);
        $date_value = null;
        if ($status === 'resolved') {
            $date_value = get_field('resolved_at', $item->ID);
        } elseif ($status === 'cancelled') {
            //Para items antiguos que todavia no tengan cancelled_at usamos resolved_at como respaldo
            $date_value = get_field('cancelled_at', $item->ID);
            if (empty($date_value)) {
                $date_value = get_field('resolved_at', $item->ID);
            }
        }
        if (empty($date_value)) {
            continue;
        }
        $date_timestamp = strtotime((string) $date_value);
        if ($date_timestamp === false || $date_timestamp > $cutoff_timestamp) {
            continue;
        }
        $order_id = (int) get_field('order_id', $item->ID);
        if ($order_id > 0) {
            $order_ids[$order_id] = true;
        }
        //Eliminación permanente del item
        wp_delete_post($item->ID, true);
    }
    //Si una orden ya no tiene items publiocados, se elimina la orden
    foreach (array_keys($order_ids) as $order_id) {
        $remainig_items = get_posts(array(
            'post_type' => 'ticket_order_item',
            'post_status' => 'publish',
            'posts_per_page' => 1,
            'fields' => 'ids',
            'meta_key' => 'order_id',
            'meta_value' => $order_id,
        ));
        if (empty($remainig_items) && get_post_type($order_id) === 'ticket_order') {
            wp_delete_post($order_id, true);
        }
    }
    //Limpieza adicional: no debe quedar ninguna orden sin items
    $orders = get_posts(array(
        'post_type' => 'ticket_order',
        'post_status' => 'publish',
        'posts_per_page' => -1,
        'fields' => 'ids',
    ));
    foreach ($orders as $order_id) {
        $remainig_items = get_post(array(
            'post_type' => 'ticket_order_item',
            'post_status' => 'publish',
            'posts_per_page' => 1,
            'fields' => 'ids',
            'meta_key' => 'order_id',
            'meta_value' => $order_id,
        ));
        if (empty($remainig_items)) {
            wp_delete_post($order_id, true);
        }
    }
}
*/
//Funcion para generar reportes
function ticketera_generate_report(WP_REST_Request $request) {
    $from = $request->get_param('from');
    $to = $request->get_param('to');
    $category = $request->get_param('category');
    $service = absint($request->get_param('service'));
    $priority = $request->get_param('priority');
    $type = $request->get_param('type');
    $group_by = $request->get_param('group_by');
    //Validar tipo de reporte
    $allowed_types = array(
        'general',
        'service',
        'attention_time',
        'period'
    );
    if (!in_array($type, $allowed_types, true)) {
        return new WP_Error('invalid_report_type', 'Tipo de reporte no válido', array('status' => 400));
    }
    //Validar agrupación
    $allowed_group_by = array('day', 'week', 'month', 'year');
    if (!in_array($group_by, $allowed_group_by, true)) {
        return new WP_Error('invalid_group_by', 'Agrupación no válida', array('status' => 400));
    }
    //Convertir fechas del filtro
    $from_timestamp = null;
    $to_timestamp = null;
    if (!empty($from)) {
        $from_timestamp = strtotime($from . ' 00:00:00');
        if ($from_timestamp === false) {
            return new WP_Error('invalid_from_date', 'La fecha inicial no es válida', array('status' => 400));
        }
    }
    if (!empty($to)) {
        $to_timestamp = strtotime($to . ' 23:59:59');
        if ($to_timestamp === false) {
            return new WP_Error('invalid_to_date', 'La fecha final no es válida', array('status' => 400));
        }
    }
    if ($from_timestamp !== null && $to_timestamp !== null && $from_timestamp > $to_timestamp) {
        return new WP_Error('invalid_date_range', 'La fecha inicial no puede ser posterior a la fecha final', array('status' => 400));
    }
    //Buscar todos los items
    $items = get_posts(array(
        'post_type' => 'ticket_order_item',
        'post_status' => 'any',
        'posts_per_page' => -1,
        'orderby' => 'date',
        'order' => 'ASC'
    ));
    //Aplicar filtros
    $filtered_items = array();
    foreach ($items as $item) {
        //Fecha de creación
        //$created_timestamp = get_post_time('U', true, $item);
        if ($type === 'attention_time') {
            $status = get_field('status', $item->ID);
            $resolved_at = get_field('resolved_at', $item->ID, false);
            $cancelled_at = get_field('cancelled_at', $item->ID, false);
            //Para cancelados
            if ($status === 'cancelled' && !empty($cancelled_at)) {
                $finished_at = $cancelled_at;
            } else {
                $finished_at = $resolved_at;
            }
            //sin fecha de finalizacion no se puede filtrar
            if (empty($finished_at)) {
                continue;
            }
            $filter_timestamp = strtotime((string) $finished_at);
            if ($filter_timestamp === false) {
                continue;
            }
        } else {
            $filter_timestamp = (int) get_post_time('U', true, $item);
        }
        //Filtro desde
        if ($from_timestamp !== null && $filter_timestamp < $from_timestamp) {
            continue;
        }
        //Filtro hasta
        if ($to_timestamp !== null && $filter_timestamp > $to_timestamp) {
            continue;
        }
        //Filtro por categoía/área
        if (!empty($category)) {
            $item_categories = wp_get_post_terms($item->ID, 'ticket_categories', array('fields' => 'slugs'));
            if (is_wp_error($item_categories)) {
                continue;
            }
            if (!in_array($category, $item_categories, true)) {
                continue;
            }
        }
        //filtro por servicio
        if ($service > 0) {
            $service_field = get_field('service_id', $item->ID);
            if ((int) $service_field !==$service) {
                continue;
            }
        }
        //filtro por prioridad
        if (!empty($priority)) {
            $item_priority = get_field('priority', $item->ID);
            if ($item_priority !== $priority) {
                continue;
            }
        }
        $filtered_items[] = $item;
    }
    //Generar reporte
    switch ($type) {
        case 'general': return ticketera_report_general($filtered_items);
        case 'service': return ticketera_report_by_service($filtered_items);
        case 'attention_time': return ticketera_report_attention_time($filtered_items);
        case 'period': return ticketera_report_by_period($filtered_items, $group_by);
    }
    return new WP_REST_Response(array());
}
//Función de reporte general
function ticketera_report_general($items) {
    $statuses = array(
        'pending' => array('label' => 'Pendiente', 'count' => 0),
        'assigned' => array('label' => 'Asignado', 'count' => 0),
        'in_progress' => array('label' => 'En proceso', 'count' => 0),
        'resolved' => array('label' => 'Resuelto', 'count' => 0),
        'closed' => array('label' => 'Cerrado', 'count' => 0),
        'cancelled' => array('label' => 'Cancelado', 'count' => 0),
    );
    foreach ($items as $item) {
        $status = get_field('status', $item->ID);
        if (isset($statuses[$status])) {
            $statuses[$status]['count']++;
        }
    }
    $total = count($items);
    $result = array();
    foreach ($statuses as $value => $data) {
        $percentage = $total > 0 ? round(($data['count'] / $total) * 100, 2) : 0;
        $result[] = array(
            'status' => $value,
            'label' => $data['label'],
            'count' => $data['count'],
            'percentage' => $percentage
        );
    }
    return new WP_REST_Response(array(
        'type' => 'general',
        'total' => $total,
        'data' => $result
    ));
}
//Función de reporte por servicio
function ticketera_report_by_service($items) {
    $services = array();
    foreach ($items as $item) {
        //Obtener el id del servicio
        $service_id = (int) get_field('service_id', $item->ID);
        //Si el item no tiene servicio, lo ignoramos
        if ($service_id <= 0) {
            continue;
        }
        //Crear el servicio si todavia no existe
        if (!isset($services[$service_id])) {
            $service_name = 'Servicio  #' .$service_id;
            //Intentar obtener el servicio directamente mediante su ID
            $service_post = get_post($service_id);
            if ($service_post instanceof WP_Post) {
                $service_name = $service_post->post_title;
            }
            $services[$service_id] = array('service_id' => $service_id, 'service_name' => $service_name, 'count' => 0);
        }
        //Incrementar cantidad de items
        $services[$service_id]['count']++;
    }
    //Convertir el array asociativo en un array normal
    $result = array_values($services);
    //Ordenar de mayor a menor cantidad
    usort($result, function($a, $b) {
        return $b['count'] <=> $a['count'];
    });
    return new WP_REST_Response(array('type' => 'service', 'total' => count($items), 'data' => $result));
}
//Función de reporte por tiempo de atención
function ticketera_report_attention_time($items) {
    $result = array();
    $total_minutes = 0;
    $items_with_time = 0;
    foreach ($items as $item) {
        $item_id = $item->ID;
        $status = get_field('status', $item_id);
        $assigned_at = get_field('assigned_at', $item_id, false);
        $resolved_at = get_field('resolved_at', $item_id, false);
        $cancelled_at = get_field('cancelled_at', $item_id, false);
        error_log('[RCU Reporte] ' . wp_json_encode(array('item_id' => $item_id, 'post_type' => get_post_type($item_id), 'status' => $status, 'assigned_at' => $assigned_at, 'resolved_at' => $resolved_at, 'cancelled_at' => $cancelled_at,)));
        // Solo considerar ítems finalizados.
        if (!in_array($status, array('resolved', 'closed', 'cancelled'), true)) {
            continue;
        }
        // No se puede calcular el tiempo real sin la fecha de asignación.
        if (empty($assigned_at)) {
            continue;
        }
        // Elegir la fecha de finalización.
        if ($status === 'cancelled' && !empty($cancelled_at)) {
            $finished_at = $cancelled_at;
        } else {
            $finished_at = $resolved_at;
        }
        if (empty($finished_at)) {
            continue;
        }
        $assigned_timestamp = strtotime((string) $assigned_at);
        $finished_timestamp = strtotime((string) $finished_at);
        // Evitar fechas inválidas o duraciones negativas.
        if ($assigned_timestamp === false || $finished_timestamp === false || $finished_timestamp < $assigned_timestamp) {
            continue;
        }
        $duration_minutes = round(($finished_timestamp - $assigned_timestamp) / 60, 2);
        $total_minutes += $duration_minutes;
        $items_with_time++;
        $result[] = array(
            'item_id' => (int) $item_id,
            'item_name' => $item->post_title,
            'status' => $status,
            'assigned_at' => (string) $assigned_at,
            'resolved_at' => (string) $finished_at,
            'cancelled_at' => !empty($cancelled_at) ? (string) $cancelled_at : null,
            'duration_minutes' => $duration_minutes
        );
    }
    // Ordenar por fecha de asignación.
    usort($result, function($a, $b) {
        return strcmp($a['assigned_at'], $b['assigned_at']);
    });
    $average_minutes = $items_with_time > 0 ? round($total_minutes / $items_with_time, 2) : 0;
    return new WP_REST_Response(array(
        'type' => 'attention_time',
        'total' => $items_with_time,
        'average_minutes' => $average_minutes,
        'data' => $result
    ), 200);
}
//Función de reporte por fecha de creación
function ticketera_report_by_period($items, $group_by) {
    $periods = array();
    foreach ($items as $item) {
        //Obtener timestamp de creación del item
        $created_timestamp = get_post_time('U', true, $item);
        if (!$created_timestamp) {
            continue;
        }
        //Crear la clave del período según la agurpación seleccionada.
        switch ($group_by) {
            case 'day':
                $period_key = wp_date('Y-m-d', $created_timestamp);
                $period_label = wp_date('d/m/Y', $created_timestamp);
                break;
            case 'week':
                $year = wp_date('o', $created_timestamp);
                $week = wp_date('W', $created_timestamp);
                $period_key = $year . '-W' . $week;
                $period_label = 'Semana ' . $week . ' - ' . $year;
                break;
            case 'month':
                $period_key = wp_date('Y-m', $created_timestamp);
                $period_label = wp_date('F Y', $created_timestamp);
                break;
            case 'year':
                $period_key = wp_date('Y', $created_timestamp);
                $period_label = wp_date('Y', $created_timestamp);
                break;
            default:
                continue 2;
        }
        //Crear el periodo si tidavía no existe
        if (!isset($periods[$period_key])) {
            $periods[$period_key] = array(
                'period' => $period_key,
                'label' => $period_label,
                'count' => 0
            );
        }
        //Incrementar de items
        $periods[$period_key]['count']++;
    }
    //Convertir array asociativo en array normal
    $result = array_values($periods);
    //ordenar cronológicamente
    usort($result, function($a, $b) {
        return strcmp($a['period'], $b['period']);
    });
    return new WP_REST_Response(array(
        'type' => 'period',
        'group_by' => $group_by,
        'total' => count($items),
        'data' => $result
    ));
}
//Función de opciones de áreas y servicios
function ticketera_report_options(WP_REST_Request $request) {
    //Áreas
    $categories = get_terms(array(
        'taxonomy' => 'ticket_categories',
        'hide_empty' => false,
        'orderby' => 'name',
        'order' => 'ASC'
    ));
    $category_data = array();
    if (!is_wp_error($categories)) {
        foreach ($categories as $category) {
            $category_data[] = array(
                'id' => (int) $category->term_id,
                'name' => $category->name,
                'slug' => $category->slug
            );
        }
    }
    //Servicios
    $services = get_posts(array(
        'post_type' => 'ticket_services',
        'post_status' => 'publish',
        'posts_per_page' => -1,
        'orderby' => 'title',
        'order' => 'ASC'
    ));
    $service_data = array();
    foreach ($services as $service) {
        $service_categories = wp_get_post_terms($service->ID, 'ticket_categories', array('fields' => 'slugs'));
        if (is_wp_error($service_categories)) {
            $service_categories = array();
        }
        $service_data[] = array(
            'id' => (int) $service->ID,
            'name' => $service->post_title,
            'categories' => $service_categories
        );
    }
    //Respuesta
    return new WP_REST_Response(
        array(
            'categories' => $category_data,
            'services' => $service_data
        ), 200
    );
}
//Tamaño optimizado para iconos de categorías de servicios
add_action('after_setup_theme', function () {
    add_image_size('rcu_category_icon', 150, 150, false);
});
/**Comprueba si un técnico tiene una asignación propia en RCU Core. Si $require_active es true, solamente permite asignaciones active o accepted. Si $require_active es false, permite consultar el historial de asignaciones, independientemente de su estado.*/
if (!function_exists('ticketera_user_can_access_order_item')) {
    function ticketera_user_can_access_order_item($item_id, $user_id, $require_active = false) {
        global $wpdb;
        $item_id = absint($item_id);
        $user_id = absint($user_id);
        if (!$item_id || !$user_id) {
            return false;
        }
        if (get_post_type($item_id) !== 'ticket_order_item') {
            return false;
        }
        if (!class_exists('RCU_Core_DB')) {
            return false;
        }
        $table = RCU_Core_DB::table('assignments');
        if ($require_active) {
            $assignment = $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT id
                     FROM {$table}
                     WHERE ticket_id = %d
                       AND staff_user_id = %d
                       AND assignment_status IN ('active', 'accepted')
                     LIMIT 1",
                    $item_id,
                    $user_id
                )
            );
        } else {
            $assignment = $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT id
                     FROM {$table}
                     WHERE ticket_id = %d
                       AND staff_user_id = %d
                     LIMIT 1",
                    $item_id,
                    $user_id
                )
            );
        }
        return !empty($assignment);
    }
}
/** Obtiene las asignaciones RCU Core de un Item y las prepara para las respuestas de la API. Incluye asignaciones activas e históricas.*/
function ticketera_get_item_assignments_for_api($ticket_id) {
    if (!class_exists('RCU_Core_Assignments') || !method_exists('RCU_Core_Assignments', 'get_for_ticket')) {
        return new WP_Error('rcu_core_unavailable', 'El módulo RCU Core no está disponible.', array('status' => 500));
    }
    $assignments = RCU_Core_Assignments::get_for_ticket(absint($ticket_id));
    if (is_wp_error($assignments)) {
        return $assignments;
    }
    if (!is_array($assignments)) {
        return new WP_Error('invalid_assignments_response', 'No se pudo obtener el historial de asignaciones.', array('status' => 500));
    }
    $current_user_id = get_current_user_id();
    $result = array();
    foreach ($assignments as $assignment) {
        $staff_user_id = (int) $assignment->staff_user_id;
        $result[] = array(
            'id' => (int) $assignment->id,
            'staff_user_id' => $staff_user_id,
            'staff_name' => isset($assignment->staff_name) ? (string) $assignment->staff_name : '',
            'assignment_status' => (string) $assignment->assignment_status,
            'assigned_at' => $assignment->assigned_at ?? null,
            'accepted_at' => $assignment->accepted_at ?? null,
            'ended_at' => $assignment->ended_at ?? null,
            'is_assigned_to_current_user' => $staff_user_id === $current_user_id,
        );
    }
    return $result;
}
/**Lista los usuarios que tienen el rol freshcoffee_staff. Acceso exclusivo para administradores.*/
function ticketera_get_staff_users(WP_REST_Request $request) {
    if (!current_user_can('manage_options')) {
        return new WP_Error('rest_forbidden', 'No tienes permiso para consultar los técnicos.', array('status' => 403));
    }
    $users = get_users(array(
        'role' => 'freshcoffee_staff',
        'orderby' => 'display_name',
        'order' => 'ASC',
        'fields' => array('ID', 'display_name'),
    ));
    $result = array();
    foreach ($users as $user) {
        $result[] = array(
            'id' => (int) $user->ID,
            'name' => (string) $user->display_name,
        );
    }
    return rest_ensure_response($result);
}
/**Asigna un técnico adicional a un Item mediante RCU Core. No reemplaza ni modifica las asignaciones existentes.*/
function ticketera_admin_assign_staff_to_item(WP_REST_Request $request) {
    if (!current_user_can('manage_options')) {
        return new WP_Error('rest_forbidden', 'No tienes permiso para asignar técnicos.', array('status' => 403));
    }
    $ticket_id = absint($request->get_param('id'));
    $staff_user_id = absint($request->get_param('staff_user_id'));
    $notes = sanitize_textarea_field($request->get_param('notes') ?? '');
    if (!$ticket_id || !$staff_user_id) {
        return new WP_Error('missing_assignment_data', 'Debes indicar el Item y el técnico.', array('status' => 400));
    }

    if (!class_exists('RCU_Core_Assignments')) {
        return new WP_Error('rcu_core_unavailable', 'El módulo RCU Core no está disponible.', array('status' => 500));
    }
    $assignment = RCU_Core_Assignments::assign($ticket_id, $staff_user_id, $notes);
    if (is_wp_error($assignment)) {
        return $assignment;
    }
    $assignments = ticketera_get_item_assignments_for_api($ticket_id);
    if (is_wp_error($assignments)) {
        return $assignments;
    }
    return rest_ensure_response(array(
        'success' => true,
        'message' => 'Técnico asignado correctamente.',
        'assignments' => $assignments,
    ));
}
/**Retira una asignación activa o aceptada. No modifica el estado global del Item.*/
function ticketera_admin_remove_assignment(WP_REST_Request $request) {

    if (!current_user_can('manage_options')) {
        return new WP_Error('rest_forbidden', 'No tienes permiso para retirar asignaciones.', array('status' => 403));
    }
    $assignment_id = absint($request->get_param('assignment_id'));
    $reason = sanitize_textarea_field($request->get_param('reason') ?? '');
    if (!$assignment_id) {
        return new WP_Error('missing_assignment_id', 'Debes indicar la asignación que deseas retirar.', array('status' => 400));
    }
    if (!class_exists('RCU_Core_Assignments')) {
        return new WP_Error('rcu_core_unavailable', 'El módulo RCU Core no está disponible.', array('status' => 500));
    }
    $removed = RCU_Core_Assignments::remove($assignment_id, $reason);
    if (is_wp_error($removed)) {
        return $removed;
    }
    return rest_ensure_response(array(
        'success' => true,
        'message' => 'Asignación retirada correctamente.',
    ));
}