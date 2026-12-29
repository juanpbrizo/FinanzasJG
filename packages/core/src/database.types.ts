export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      ajustes_inversion: {
        Row: {
          capital: number
          created_at: string
          fecha: string
          id: string
          inversion_id: string
          nota: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          capital: number
          created_at?: string
          fecha: string
          id?: string
          inversion_id: string
          nota?: string | null
          usuario_id?: string
        }
        Update: {
          capital?: number
          created_at?: string
          fecha?: string
          id?: string
          inversion_id?: string
          nota?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ajustes_inversion_inversion_id_fkey'
            columns: ['inversion_id']
            isOneToOne: false
            referencedRelation: 'inversiones'
            referencedColumns: ['id']
          },
        ]
      }
      aportes_pendientes: {
        Row: {
          created_at: string
          frasco_id: string
          monto: number
          motivo: string
          periodo_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          frasco_id: string
          monto: number
          motivo: string
          periodo_id: string
        }
        Update: {
          created_at?: string
          frasco_id?: string
          monto?: number
          motivo?: string
          periodo_id?: string
        }
        Relationships: []
      }
      aportes_pendientes_inversion: {
        Row: {
          created_at: string
          inversion_id: string
          monto: number
          motivo: string
          periodo_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          inversion_id: string
          monto: number
          motivo: string
          periodo_id: string
        }
        Update: {
          created_at?: string
          inversion_id?: string
          monto?: number
          motivo?: string
          periodo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'aportes_pendientes_inversion_inversion_id_fkey'
            columns: ['inversion_id']
            isOneToOne: false
            referencedRelation: 'inversiones'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'aportes_pendientes_inversion_periodo_id_fkey'
            columns: ['periodo_id']
            isOneToOne: false
            referencedRelation: 'periodos_mes'
            referencedColumns: ['id']
          },
        ]
      }
      categorias_mensuales: {
        Row: {
          created_at: string
          fondo_mensual_id: string
          id: string
          monto_presupuestado: number
          nombre: string
          plantilla_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fondo_mensual_id: string
          id?: string
          monto_presupuestado?: number
          nombre: string
          plantilla_id?: string | null
        }
        Update: {
          created_at?: string
          fondo_mensual_id?: string
          id?: string
          monto_presupuestado?: number
          nombre?: string
          plantilla_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'categorias_mensuales_fondo_mensual_id_fkey'
            columns: ['fondo_mensual_id']
            isOneToOne: false
            referencedRelation: 'fondos_mensuales'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'categorias_mensuales_plantilla_id_fkey'
            columns: ['plantilla_id']
            isOneToOne: false
            referencedRelation: 'categorias_plantilla'
            referencedColumns: ['id']
          },
        ]
      }
      categorias_plantilla: {
        Row: {
          activo: boolean
          created_at: string
          fondo_plantilla_id: string
          id: string
          monto_sugerido: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          fondo_plantilla_id: string
          id?: string
          monto_sugerido?: number
          nombre: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          fondo_plantilla_id?: string
          id?: string
          monto_sugerido?: number
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: 'categorias_plantilla_fondo_plantilla_id_fkey'
            columns: ['fondo_plantilla_id']
            isOneToOne: false
            referencedRelation: 'fondos_plantilla'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'categorias_plantilla_fondo_plantilla_id_fkey'
            columns: ['fondo_plantilla_id']
            isOneToOne: false
            referencedRelation: 'v_metas_ahorro'
            referencedColumns: ['plantilla_id']
          },
        ]
      }
      compras_cuotas: {
        Row: {
          cantidad_cuotas: number
          categoria_plantilla_id: string | null
          created_at: string
          cotizacion: number | null
          descripcion: string
          es_monto_variable: boolean
          fecha_compra: string
          id: string
          moneda: string
          monto_original: number | null
          monto_total: number
          primer_periodo_impacto: string
          recalculo_desde_cuota: number | null
          saldo_recalculado: number | null
          tarjeta_id: string
          tipo_cotizacion: string | null
        }
        ComputedFields: never
        Insert: {
          cantidad_cuotas: number
          categoria_plantilla_id?: string | null
          created_at?: string
          cotizacion?: number | null
          descripcion: string
          es_monto_variable?: boolean
          fecha_compra: string
          id?: string
          moneda?: string
          monto_original?: number | null
          monto_total: number
          primer_periodo_impacto: string
          recalculo_desde_cuota?: number | null
          saldo_recalculado?: number | null
          tarjeta_id: string
          tipo_cotizacion?: string | null
        }
        Update: {
          cantidad_cuotas?: number
          categoria_plantilla_id?: string | null
          created_at?: string
          cotizacion?: number | null
          descripcion?: string
          es_monto_variable?: boolean
          fecha_compra?: string
          id?: string
          moneda?: string
          monto_original?: number | null
          monto_total?: number
          primer_periodo_impacto?: string
          recalculo_desde_cuota?: number | null
          saldo_recalculado?: number | null
          tarjeta_id?: string
          tipo_cotizacion?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'compras_cuotas_categoria_plantilla_id_fkey'
            columns: ['categoria_plantilla_id']
            isOneToOne: false
            referencedRelation: 'categorias_plantilla'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'compras_cuotas_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'tarjetas_credito'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'compras_cuotas_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'v_resumen_tarjetas'
            referencedColumns: ['tarjeta_id']
          },
        ]
      }
      cotizaciones_usuario: {
        Row: {
          actualizado_en: string
          tipo: string
          usuario_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          tipo: string
          usuario_id?: string
          valor: number
        }
        Update: {
          actualizado_en?: string
          tipo?: string
          usuario_id?: string
          valor?: number
        }
        Relationships: []
      }
      cuentas: {
        Row: {
          activa: boolean
          created_at: string
          fecha_saldo_inicial: string
          id: string
          moneda: string
          nombre: string
          saldo_inicial: number
          tipo: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          created_at?: string
          fecha_saldo_inicial?: string
          id?: string
          moneda?: string
          nombre: string
          saldo_inicial?: number
          tipo?: string
          usuario_id?: string
        }
        Update: {
          activa?: boolean
          created_at?: string
          fecha_saldo_inicial?: string
          id?: string
          moneda?: string
          nombre?: string
          saldo_inicial?: number
          tipo?: string
          usuario_id?: string
        }
        Relationships: []
      }
      correcciones_deuda: {
        Row: {
          created_at: string
          deuda_id: string
          fecha: string
          id: string
          monto: number
          nota: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deuda_id: string
          fecha: string
          id?: string
          monto: number
          nota?: string | null
          usuario_id?: string
        }
        Update: {
          created_at?: string
          deuda_id?: string
          fecha?: string
          id?: string
          monto?: number
          nota?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'correcciones_deuda_deuda_id_fkey'
            columns: ['deuda_id']
            isOneToOne: false
            referencedRelation: 'deudas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'correcciones_deuda_deuda_id_fkey'
            columns: ['deuda_id']
            isOneToOne: false
            referencedRelation: 'v_deudas'
            referencedColumns: ['id']
          },
        ]
      }
      deudas: {
        Row: {
          archivado_at: string | null
          created_at: string
          fondo_plantilla_id: string | null
          id: string
          moneda: string
          monto_inicial: number
          nombre: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          archivado_at?: string | null
          created_at?: string
          fondo_plantilla_id?: string | null
          id?: string
          moneda?: string
          monto_inicial: number
          nombre: string
          usuario_id?: string
        }
        Update: {
          archivado_at?: string | null
          created_at?: string
          fondo_plantilla_id?: string | null
          id?: string
          moneda?: string
          monto_inicial?: number
          nombre?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'deudas_fondo_plantilla_id_fkey'
            columns: ['fondo_plantilla_id']
            isOneToOne: false
            referencedRelation: 'fondos_plantilla'
            referencedColumns: ['id']
          },
        ]
      }
      fondos_mensuales: {
        Row: {
          ahorro_arrastrado: number
          convertido: boolean
          created_at: string
          de_servicios: boolean
          id: string
          monto_presupuestado: number
          nombre: string
          periodo_id: string
          plantilla_id: string | null
          prioridad: number
          tipo: Database['public']['Enums']['tipo_fondo']
        }
        ComputedFields: never
        Insert: {
          ahorro_arrastrado?: number
          convertido?: boolean
          created_at?: string
          de_servicios?: boolean
          id?: string
          monto_presupuestado?: number
          nombre: string
          periodo_id: string
          plantilla_id?: string | null
          prioridad?: number
          tipo?: Database['public']['Enums']['tipo_fondo']
        }
        Update: {
          ahorro_arrastrado?: number
          convertido?: boolean
          created_at?: string
          de_servicios?: boolean
          id?: string
          monto_presupuestado?: number
          nombre?: string
          periodo_id?: string
          plantilla_id?: string | null
          prioridad?: number
          tipo?: Database['public']['Enums']['tipo_fondo']
        }
        Relationships: [
          {
            foreignKeyName: 'fondos_mensuales_periodo_id_fkey'
            columns: ['periodo_id']
            isOneToOne: false
            referencedRelation: 'periodos_mes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'fondos_mensuales_periodo_id_fkey'
            columns: ['periodo_id']
            isOneToOne: false
            referencedRelation: 'v_analytics_anual'
            referencedColumns: ['periodo_id']
          },
          {
            foreignKeyName: 'fondos_mensuales_periodo_id_fkey'
            columns: ['periodo_id']
            isOneToOne: false
            referencedRelation: 'v_resumen_periodo'
            referencedColumns: ['periodo_id']
          },
          {
            foreignKeyName: 'fondos_mensuales_plantilla_id_fkey'
            columns: ['plantilla_id']
            isOneToOne: false
            referencedRelation: 'fondos_plantilla'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'fondos_mensuales_plantilla_id_fkey'
            columns: ['plantilla_id']
            isOneToOne: false
            referencedRelation: 'v_metas_ahorro'
            referencedColumns: ['plantilla_id']
          },
        ]
      }
      fondos_plantilla: {
        Row: {
          activo: boolean
          created_at: string
          id: string
          meta_fecha: string | null
          meta_inicial: number
          meta_monto: number | null
          monto_sugerido: number
          nombre: string
          para_tags: boolean
          prioridad: number
          tipo: Database['public']['Enums']['tipo_fondo']
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          id?: string
          meta_fecha?: string | null
          meta_inicial?: number
          meta_monto?: number | null
          monto_sugerido?: number
          nombre: string
          para_tags?: boolean
          prioridad?: number
          tipo?: Database['public']['Enums']['tipo_fondo']
          usuario_id?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          id?: string
          meta_fecha?: string | null
          meta_inicial?: number
          meta_monto?: number | null
          monto_sugerido?: number
          nombre?: string
          para_tags?: boolean
          prioridad?: number
          tipo?: Database['public']['Enums']['tipo_fondo']
          usuario_id?: string
        }
        Relationships: []
      }
      frascos: {
        Row: {
          aporte_automatico: number | null
          archivado_at: string | null
          created_at: string
          fecha_objetivo: string | null
          id: string
          moneda: string
          nombre: string
          saldo_inicial: number
          tope: number | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          aporte_automatico?: number | null
          archivado_at?: string | null
          created_at?: string
          fecha_objetivo?: string | null
          id?: string
          moneda?: string
          nombre: string
          saldo_inicial?: number
          tope?: number | null
          usuario_id?: string
        }
        Update: {
          aporte_automatico?: number | null
          archivado_at?: string | null
          created_at?: string
          fecha_objetivo?: string | null
          id?: string
          moneda?: string
          nombre?: string
          saldo_inicial?: number
          tope?: number | null
          usuario_id?: string
        }
        Relationships: []
      }
      ingresos: {
        Row: {
          cotizacion: number | null
          created_at: string
          cuenta_id: string | null
          descripcion: string
          es_fijo: boolean
          fecha: string
          id: string
          moneda: string
          monto: number
          monto_original: number | null
          periodo_id: string
          tipo_cotizacion: string | null
        }
        ComputedFields: never
        Insert: {
          cotizacion?: number | null
          created_at?: string
          cuenta_id?: string | null
          descripcion: string
          es_fijo?: boolean
          fecha?: string
          id?: string
          moneda?: string
          monto: number
          monto_original?: number | null
          periodo_id: string
          tipo_cotizacion?: string | null
        }
        Update: {
          cotizacion?: number | null
          created_at?: string
          cuenta_id?: string | null
          descripcion?: string
          es_fijo?: boolean
          fecha?: string
          id?: string
          moneda?: string
          monto?: number
          monto_original?: number | null
          periodo_id?: string
          tipo_cotizacion?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'ingresos_cuenta_id_fkey'
            columns: ['cuenta_id']
            isOneToOne: false
            referencedRelation: 'cuentas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ingresos_cuenta_id_fkey'
            columns: ['cuenta_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_cuentas'
            referencedColumns: ['cuenta_id']
          },
          {
            foreignKeyName: 'ingresos_periodo_id_fkey'
            columns: ['periodo_id']
            isOneToOne: false
            referencedRelation: 'periodos_mes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ingresos_periodo_id_fkey'
            columns: ['periodo_id']
            isOneToOne: false
            referencedRelation: 'v_analytics_anual'
            referencedColumns: ['periodo_id']
          },
          {
            foreignKeyName: 'ingresos_periodo_id_fkey'
            columns: ['periodo_id']
            isOneToOne: false
            referencedRelation: 'v_resumen_periodo'
            referencedColumns: ['periodo_id']
          },
        ]
      }
      inversiones: {
        Row: {
          aporte_automatico: number | null
          archivado_at: string | null
          capital_inicial: number
          capitalizacion_meses: number
          created_at: string
          fecha_inicio: string
          id: string
          moneda: string
          nombre: string
          tna_estimada: number
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          aporte_automatico?: number | null
          archivado_at?: string | null
          capital_inicial?: number
          capitalizacion_meses?: number
          created_at?: string
          fecha_inicio?: string
          id?: string
          moneda?: string
          nombre: string
          tna_estimada: number
          usuario_id?: string
        }
        Update: {
          aporte_automatico?: number | null
          archivado_at?: string | null
          capital_inicial?: number
          capitalizacion_meses?: number
          created_at?: string
          fecha_inicio?: string
          id?: string
          moneda?: string
          nombre?: string
          tna_estimada?: number
          usuario_id?: string
        }
        Relationships: []
      }
      movimientos: {
        Row: {
          ajustado_manualmente: boolean
          categoria_mensual_id: string
          compra_cuota_id: string | null
          cotizacion: number | null
          created_at: string
          cuenta_id: string | null
          descripcion: string
          fecha_transaccion: string
          id: string
          medio_pago: Database['public']['Enums']['medio_pago']
          moneda: string
          monto: number
          monto_original: number | null
          monto_teorico: number | null
          numero_cuota: number | null
          periodo_servicio: string | null
          periodo_suscripcion: string | null
          servicio_id: string | null
          suscripcion_id: string | null
          tarjeta_id: string | null
          tipo_cotizacion: string | null
          total_cuotas: number | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          ajustado_manualmente?: boolean
          categoria_mensual_id: string
          compra_cuota_id?: string | null
          cotizacion?: number | null
          created_at?: string
          cuenta_id?: string | null
          descripcion: string
          fecha_transaccion: string
          id?: string
          medio_pago?: Database['public']['Enums']['medio_pago']
          moneda?: string
          monto: number
          monto_original?: number | null
          monto_teorico?: number | null
          numero_cuota?: number | null
          periodo_servicio?: string | null
          periodo_suscripcion?: string | null
          servicio_id?: string | null
          suscripcion_id?: string | null
          tarjeta_id?: string | null
          tipo_cotizacion?: string | null
          total_cuotas?: number | null
          usuario_id?: string
        }
        Update: {
          ajustado_manualmente?: boolean
          categoria_mensual_id?: string
          compra_cuota_id?: string | null
          cotizacion?: number | null
          created_at?: string
          cuenta_id?: string | null
          descripcion?: string
          fecha_transaccion?: string
          id?: string
          medio_pago?: Database['public']['Enums']['medio_pago']
          moneda?: string
          monto?: number
          monto_original?: number | null
          monto_teorico?: number | null
          numero_cuota?: number | null
          periodo_servicio?: string | null
          periodo_suscripcion?: string | null
          servicio_id?: string | null
          suscripcion_id?: string | null
          tarjeta_id?: string | null
          tipo_cotizacion?: string | null
          total_cuotas?: number | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'movimientos_servicio_id_fkey'
            columns: ['servicio_id']
            isOneToOne: false
            referencedRelation: 'servicios_fijos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimientos_categoria_mensual_id_fkey'
            columns: ['categoria_mensual_id']
            isOneToOne: false
            referencedRelation: 'categorias_mensuales'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimientos_compra_cuota_id_fkey'
            columns: ['compra_cuota_id']
            isOneToOne: false
            referencedRelation: 'compras_cuotas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimientos_compra_cuota_id_fkey'
            columns: ['compra_cuota_id']
            isOneToOne: false
            referencedRelation: 'v_cuotas_detalle'
            referencedColumns: ['compra_cuota_id']
          },
          {
            foreignKeyName: 'movimientos_compra_cuota_id_fkey'
            columns: ['compra_cuota_id']
            isOneToOne: false
            referencedRelation: 'v_estado_compra_cuotas'
            referencedColumns: ['compra_cuota_id']
          },
          {
            foreignKeyName: 'movimientos_cuenta_id_fkey'
            columns: ['cuenta_id']
            isOneToOne: false
            referencedRelation: 'cuentas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimientos_cuenta_id_fkey'
            columns: ['cuenta_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_cuentas'
            referencedColumns: ['cuenta_id']
          },
          {
            foreignKeyName: 'movimientos_suscripcion_id_fkey'
            columns: ['suscripcion_id']
            isOneToOne: false
            referencedRelation: 'suscripciones'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimientos_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'tarjetas_credito'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimientos_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'v_resumen_tarjetas'
            referencedColumns: ['tarjeta_id']
          },
        ]
      }
      movimientos_cuenta: {
        Row: {
          created_at: string
          descripcion: string | null
          desde_cuenta_id: string | null
          fecha: string
          hacia_cuenta_id: string | null
          id: string
          monto: number
          monto_destino: number | null
          tipo: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descripcion?: string | null
          desde_cuenta_id?: string | null
          fecha?: string
          hacia_cuenta_id?: string | null
          id?: string
          monto: number
          monto_destino?: number | null
          tipo: string
          usuario_id?: string
        }
        Update: {
          created_at?: string
          descripcion?: string | null
          desde_cuenta_id?: string | null
          fecha?: string
          hacia_cuenta_id?: string | null
          id?: string
          monto?: number
          monto_destino?: number | null
          tipo?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'movimientos_cuenta_desde_cuenta_id_fkey'
            columns: ['desde_cuenta_id']
            isOneToOne: false
            referencedRelation: 'cuentas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimientos_cuenta_desde_cuenta_id_fkey'
            columns: ['desde_cuenta_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_cuentas'
            referencedColumns: ['cuenta_id']
          },
          {
            foreignKeyName: 'movimientos_cuenta_hacia_cuenta_id_fkey'
            columns: ['hacia_cuenta_id']
            isOneToOne: false
            referencedRelation: 'cuentas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimientos_cuenta_hacia_cuenta_id_fkey'
            columns: ['hacia_cuenta_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_cuentas'
            referencedColumns: ['cuenta_id']
          },
        ]
      }
      periodos_mes: {
        Row: {
          arrastra_saldo: boolean
          created_at: string
          estado: Database['public']['Enums']['estado_periodo']
          id: string
          inicializado_at: string | null
          periodo: string
          saldo_arrastrado: number
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          arrastra_saldo?: boolean
          created_at?: string
          estado?: Database['public']['Enums']['estado_periodo']
          id?: string
          inicializado_at?: string | null
          periodo: string
          saldo_arrastrado?: number
          usuario_id: string
        }
        Update: {
          arrastra_saldo?: boolean
          created_at?: string
          estado?: Database['public']['Enums']['estado_periodo']
          id?: string
          inicializado_at?: string | null
          periodo?: string
          saldo_arrastrado?: number
          usuario_id?: string
        }
        Relationships: []
      }
      plata_apartada: {
        Row: {
          cotizacion: number | null
          created_at: string
          deuda_id: string | null
          fecha: string
          fondo_origen_id: string | null
          frasco_id: string | null
          id: string
          inversion_id: string | null
          moneda: string
          movimiento_cuenta_id: string | null
          monto: number
          monto_original: number | null
          nota: string | null
          origen: string
          periodo_id: string
          tipo_cotizacion: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          cotizacion?: number | null
          created_at?: string
          deuda_id?: string | null
          fecha: string
          fondo_origen_id?: string | null
          frasco_id?: string | null
          id?: string
          inversion_id?: string | null
          moneda?: string
          movimiento_cuenta_id?: string | null
          monto: number
          monto_original?: number | null
          nota?: string | null
          origen?: string
          periodo_id: string
          tipo_cotizacion?: string | null
          usuario_id?: string
        }
        Update: {
          cotizacion?: number | null
          created_at?: string
          deuda_id?: string | null
          fecha?: string
          fondo_origen_id?: string | null
          frasco_id?: string | null
          id?: string
          inversion_id?: string | null
          moneda?: string
          movimiento_cuenta_id?: string | null
          monto?: number
          monto_original?: number | null
          nota?: string | null
          origen?: string
          periodo_id?: string
          tipo_cotizacion?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'plata_apartada_deuda_id_fkey'
            columns: ['deuda_id']
            isOneToOne: false
            referencedRelation: 'deudas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'plata_apartada_deuda_id_fkey'
            columns: ['deuda_id']
            isOneToOne: false
            referencedRelation: 'v_deudas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'plata_apartada_movimiento_cuenta_id_fkey'
            columns: ['movimiento_cuenta_id']
            isOneToOne: false
            referencedRelation: 'movimientos_cuenta'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'plata_apartada_fondo_origen_id_fkey'
            columns: ['fondo_origen_id']
            isOneToOne: false
            referencedRelation: 'fondos_mensuales'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'plata_apartada_frasco_id_fkey'
            columns: ['frasco_id']
            isOneToOne: false
            referencedRelation: 'frascos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'plata_apartada_inversion_id_fkey'
            columns: ['inversion_id']
            isOneToOne: false
            referencedRelation: 'inversiones'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'plata_apartada_periodo_id_fkey'
            columns: ['periodo_id']
            isOneToOne: false
            referencedRelation: 'periodos_mes'
            referencedColumns: ['id']
          },
        ]
      }
      preferencias_usuario: {
        Row: {
          actualizado_at: string
          usa_fondos: boolean
          usuario_id: string
        }
        Insert: {
          actualizado_at?: string
          usa_fondos?: boolean
          usuario_id?: string
        }
        Update: {
          actualizado_at?: string
          usa_fondos?: boolean
          usuario_id?: string
        }
        Relationships: []
      }
      reglas_categoria: {
        Row: {
          categoria_plantilla_id: string
          created_at: string
          id: string
          patron: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          categoria_plantilla_id: string
          created_at?: string
          id?: string
          patron: string
          usuario_id?: string
        }
        Update: {
          categoria_plantilla_id?: string
          created_at?: string
          id?: string
          patron?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'reglas_categoria_categoria_plantilla_id_fkey'
            columns: ['categoria_plantilla_id']
            isOneToOne: false
            referencedRelation: 'categorias_plantilla'
            referencedColumns: ['id']
          },
        ]
      }
      resumenes_pagados: {
        Row: {
          id: string
          pagado_en: string
          periodo_pago: string
          tarjeta_id: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          pagado_en?: string
          periodo_pago: string
          tarjeta_id: string
          usuario_id?: string
        }
        Update: {
          id?: string
          pagado_en?: string
          periodo_pago?: string
          tarjeta_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'resumenes_pagados_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'tarjetas_credito'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'resumenes_pagados_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'v_resumen_tarjetas'
            referencedColumns: ['tarjeta_id']
          },
        ]
      }
      salarios_anteriores: {
        Row: {
          created_at: string
          moneda: string
          monto: number
          periodo: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          moneda?: string
          monto: number
          periodo: string
          usuario_id?: string
        }
        Update: {
          created_at?: string
          moneda?: string
          monto?: number
          periodo?: string
          usuario_id?: string
        }
        Relationships: []
      }
      servicios_fijos: {
        Row: {
          activo: boolean
          archivado_at: string | null
          categoria_plantilla_id: string | null
          created_at: string
          cuenta_id: string | null
          dia_cobro: number
          id: string
          medio_pago: Database['public']['Enums']['medio_pago']
          nombre: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          archivado_at?: string | null
          categoria_plantilla_id?: string | null
          created_at?: string
          cuenta_id?: string | null
          dia_cobro?: number
          id?: string
          medio_pago?: Database['public']['Enums']['medio_pago']
          nombre: string
          usuario_id?: string
        }
        Update: {
          activo?: boolean
          archivado_at?: string | null
          categoria_plantilla_id?: string | null
          created_at?: string
          cuenta_id?: string | null
          dia_cobro?: number
          id?: string
          medio_pago?: Database['public']['Enums']['medio_pago']
          nombre?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'servicios_fijos_categoria_plantilla_id_fkey'
            columns: ['categoria_plantilla_id']
            isOneToOne: false
            referencedRelation: 'categorias_plantilla'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'servicios_fijos_cuenta_id_fkey'
            columns: ['cuenta_id']
            isOneToOne: false
            referencedRelation: 'cuentas'
            referencedColumns: ['id']
          },
        ]
      }
      servicios_montos: {
        Row: {
          created_at: string
          desde: string
          moneda: string
          monto: number
          servicio_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          desde: string
          moneda?: string
          monto: number
          servicio_id: string
        }
        Update: {
          created_at?: string
          desde?: string
          moneda?: string
          monto?: number
          servicio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'servicios_montos_servicio_id_fkey'
            columns: ['servicio_id']
            isOneToOne: false
            referencedRelation: 'servicios_fijos'
            referencedColumns: ['id']
          },
        ]
      }
      suscripciones: {
        Row: {
          activa: boolean
          categoria_plantilla_id: string | null
          created_at: string
          dia_vencimiento: number
          frecuencia: Database['public']['Enums']['frecuencia_suscripcion']
          id: string
          mes_cobro_anual: number | null
          moneda: string
          monto: number
          nombre: string
          tarjeta_id: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          categoria_plantilla_id?: string | null
          created_at?: string
          dia_vencimiento: number
          frecuencia?: Database['public']['Enums']['frecuencia_suscripcion']
          id?: string
          mes_cobro_anual?: number | null
          moneda?: string
          monto: number
          nombre: string
          tarjeta_id: string
          usuario_id?: string
        }
        Update: {
          activa?: boolean
          categoria_plantilla_id?: string | null
          created_at?: string
          dia_vencimiento?: number
          frecuencia?: Database['public']['Enums']['frecuencia_suscripcion']
          id?: string
          mes_cobro_anual?: number | null
          moneda?: string
          monto?: number
          nombre?: string
          tarjeta_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'suscripciones_categoria_plantilla_id_fkey'
            columns: ['categoria_plantilla_id']
            isOneToOne: false
            referencedRelation: 'categorias_plantilla'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'suscripciones_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'tarjetas_credito'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'suscripciones_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'v_resumen_tarjetas'
            referencedColumns: ['tarjeta_id']
          },
        ]
      }
      tarjetas_credito: {
        Row: {
          activa: boolean
          created_at: string
          dia_cierre: number
          dia_vencimiento: number
          entidad: string
          id: string
          limite_total: number
          marca: string
          mes_impacto_offset: number
          nombre: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          created_at?: string
          dia_cierre: number
          dia_vencimiento: number
          entidad?: string
          id?: string
          limite_total?: number
          marca?: string
          mes_impacto_offset?: number
          nombre: string
          usuario_id?: string
        }
        Update: {
          activa?: boolean
          created_at?: string
          dia_cierre?: number
          dia_vencimiento?: number
          entidad?: string
          id?: string
          limite_total?: number
          marca?: string
          mes_impacto_offset?: number
          nombre?: string
          usuario_id?: string
        }
        Relationships: []
      }
      transferencias_fondos: {
        Row: {
          created_at: string
          fecha: string
          fondo_destino_id: string
          fondo_origen_id: string | null
          id: string
          monto: number
          motivo: string | null
          periodo_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fecha?: string
          fondo_destino_id: string
          fondo_origen_id?: string | null
          id?: string
          monto: number
          motivo?: string | null
          periodo_id: string
        }
        Update: {
          created_at?: string
          fecha?: string
          fondo_destino_id?: string
          fondo_origen_id?: string | null
          id?: string
          monto?: number
          motivo?: string | null
          periodo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'transferencias_fondos_fondo_destino_id_fkey'
            columns: ['fondo_destino_id']
            isOneToOne: false
            referencedRelation: 'fondos_mensuales'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transferencias_fondos_fondo_origen_id_fkey'
            columns: ['fondo_origen_id']
            isOneToOne: false
            referencedRelation: 'fondos_mensuales'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transferencias_fondos_periodo_id_fkey'
            columns: ['periodo_id']
            isOneToOne: false
            referencedRelation: 'periodos_mes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transferencias_fondos_periodo_id_fkey'
            columns: ['periodo_id']
            isOneToOne: false
            referencedRelation: 'v_analytics_anual'
            referencedColumns: ['periodo_id']
          },
          {
            foreignKeyName: 'transferencias_fondos_periodo_id_fkey'
            columns: ['periodo_id']
            isOneToOne: false
            referencedRelation: 'v_resumen_periodo'
            referencedColumns: ['periodo_id']
          },
        ]
      }
    }
    Views: {
      v_analytics_anual: {
        Row: {
          deuda_tc_comprometida: number | null
          monto_ahorro_inversion: number | null
          periodo: string
          periodo_id: string
          total_gastado: number
          total_ingresos: number
          total_presupuestado: number
        }
        ComputedFields: never
        Relationships: []
      }
      v_cargos_sin_categoria: {
        Row: {
          descripcion: string | null
          id: string | null
          monto: number | null
          tarjeta_id: string | null
          tipo: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_cuotas_detalle: {
        Row: {
          compra_cuota_id: string
          monto: number | null
          numero_cuota: number | null
          pagada: boolean | null
          periodo: string | null
          tarjeta_id: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'compras_cuotas_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'tarjetas_credito'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'compras_cuotas_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'v_resumen_tarjetas'
            referencedColumns: ['tarjeta_id']
          },
        ]
      }
      v_estado_compra_cuotas: {
        Row: {
          compra_cuota_id: string
          cuotas_pagadas: number
          cuotas_pendientes: number
          cuotas_totales: number
          descripcion: string
          desvio_acumulado: number | null
          monto_pactado_original: number
          saldo_pendiente: number
          tarjeta_id: string
          total_pagado_acumulado: number
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'compras_cuotas_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'tarjetas_credito'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'compras_cuotas_tarjeta_id_fkey'
            columns: ['tarjeta_id']
            isOneToOne: false
            referencedRelation: 'v_resumen_tarjetas'
            referencedColumns: ['tarjeta_id']
          },
        ]
      }
      v_deudas: {
        Row: {
          archivado_at: string | null
          created_at: string
          fondo_plantilla_id: string | null
          id: string
          moneda: string
          monto_inicial: number
          nombre: string
          pagado: number
          saldo: number
          usuario_id: string
        }
        ComputedFields: never
        Relationships: []
      }
      v_frascos: {
        Row: {
          aporte_automatico: number | null
          archivado_at: string | null
          created_at: string
          fecha_objetivo: string | null
          id: string
          moneda: string
          movimientos: number
          nombre: string
          saldo: number
          saldo_inicial: number
          tope: number | null
          usuario_id: string
        }
        ComputedFields: never
        Relationships: []
      }
      v_inversiones: {
        Row: {
          aporte_automatico: number | null
          archivado_at: string | null
          capital: number
          capital_inicial: number
          capitalizacion_meses: number
          created_at: string
          fecha_ajuste: string | null
          fecha_inicio: string
          id: string
          moneda: string
          movimientos: number
          nombre: string
          tna_estimada: number
          usuario_id: string
        }
        ComputedFields: never
        Relationships: []
      }
      v_metas_ahorro: {
        Row: {
          acumulado: number | null
          meses: number
          meta_fecha: string | null
          meta_inicial: number
          meta_monto: number | null
          monto_sugerido: number
          nombre: string
          plantilla_id: string
          tipo: Database['public']['Enums']['tipo_fondo']
        }
        ComputedFields: never
        Relationships: []
      }
      v_plata_sin_fondos: {
        Row: {
          guardado_en_fondos: number | null
          libre: number | null
          periodo_id: string | null
          usuario_id: string | null
        }
        Relationships: []
      }
      v_resumen_periodo: {
        Row: {
          arrastre_desde: string | null
          dinero_sin_asignar: number | null
          periodo: string
          periodo_id: string
          saldo_arrastrado: number
          total_apartado: number
          total_gastado: number
          total_ingresos: number
          total_presupuestado: number
          usuario_id: string
        }
        ComputedFields: never
        Relationships: []
      }
      v_resumen_tarjetas: {
        Row: {
          comprometido: number | null
          disponible: number | null
          limite_total: number
          nombre: string
          tarjeta_id: string
        }
        ComputedFields: never
        Relationships: []
      }
      v_saldos_cuentas: {
        Row: {
          activa: boolean
          cuenta_id: string
          fecha_saldo_inicial: string
          moneda: string
          nombre: string
          saldo: number | null
          saldo_inicial: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean | null
          cuenta_id?: string | null
          fecha_saldo_inicial?: string | null
          moneda?: string | null
          nombre?: string | null
          saldo?: never
          saldo_inicial?: number | null
          tipo?: string | null
        }
        Update: {
          activa?: boolean | null
          cuenta_id?: string | null
          fecha_saldo_inicial?: string | null
          moneda?: string | null
          nombre?: string | null
          saldo?: never
          saldo_inicial?: number | null
          tipo?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      actualizar_cuota_individual: {
        Args: { p_movimiento_id: string; p_nuevo_monto: number }
        Returns: undefined
      }
      asignar_a_fondo: {
        Args: { p_destino_id: string; p_monto: number; p_motivo?: string; p_periodo_id: string }
        Returns: string
      }
      ajustar_inversion: {
        Args: { p_capital: number; p_fecha?: string; p_inversion_id: string; p_nota?: string }
        Returns: string
      }
      borrar_ajuste_inversion: { Args: { p_id: string }; Returns: undefined }
      borrar_movimiento_frasco: { Args: { p_id: string }; Returns: undefined }
      borrar_movimiento_inversion: { Args: { p_id: string }; Returns: undefined }
      calcular_primer_periodo_impacto: {
        Args: { p_dia_cierre: number; p_fecha_compra: string; p_mes_impacto_offset?: number }
        Returns: string
      }
      cambiar_monto_servicio: {
        Args: { p_desde: string; p_moneda: string; p_monto: number; p_servicio_id: string }
        Returns: undefined
      }
      cancelar_cambio_servicio: {
        Args: { p_desde: string; p_servicio_id: string }
        Returns: undefined
      }
      crear_servicio: {
        Args: {
          p_categoria_plantilla_id?: string
          p_cuenta_id?: string
          p_desde: string
          p_dia_cobro: number
          p_medio_pago: Database['public']['Enums']['medio_pago']
          p_moneda: string
          p_monto: number
          p_nombre: string
        }
        Returns: string
      }
      eliminar_servicio: { Args: { p_servicio_id: string }; Returns: undefined }
      cerrar_periodo: { Args: { p_periodo: string }; Returns: undefined }
      configurar_inicio: {
        Args: { p_fecha: string; p_fondos: Json; p_ingreso: number; p_periodo: string }
        Returns: string
      }
      convertir_fondos_ahorro: {
        Args: { p_fondos: Json; p_simular?: boolean }
        Returns: Json
      }
      convertir_fondos_inversion: {
        Args: { p_fondos: Json; p_simular?: boolean }
        Returns: Json
      }
      editar_compra_cuotas: {
        Args: {
          p_cantidad_cuotas: number
          p_categoria_plantilla_id: string
          p_compra_cuota_id: string
          p_cotizacion?: number
          p_descripcion: string
          p_es_monto_variable?: boolean
          p_fecha_compra: string
          p_moneda?: string
          p_monto_original?: number
          p_monto_total: number
          p_primer_periodo_impacto: string
          p_tarjeta_id: string
          p_tipo_cotizacion?: string
        }
        Returns: undefined
      }
      editar_ingreso_fijo: {
        Args: {
          p_cotizacion?: number
          p_cuenta_id?: string
          p_descripcion: string
          p_fecha: string
          p_ingreso_id: string
          p_moneda?: string
          p_monto: number
          p_monto_original?: number
          p_tipo_cotizacion?: string
        }
        Returns: number
      }
      eliminar_mi_cuenta: { Args: never; Returns: undefined }
      es_categoria_mensual_propia: { Args: { p_id: string }; Returns: boolean }
      es_categoria_plantilla_propia: { Args: { p_id: string }; Returns: boolean }
      es_compra_cuota_propia: { Args: { p_id: string }; Returns: boolean }
      es_cuenta_propia: { Args: { p_id: string }; Returns: boolean }
      es_fondo_mensual_propio: { Args: { p_id: string }; Returns: boolean }
      es_fondo_plantilla_propio: { Args: { p_id: string }; Returns: boolean }
      es_periodo_propio: { Args: { p_id: string }; Returns: boolean }
      es_tarjeta_propia: { Args: { p_id: string }; Returns: boolean }
      crear_tag: {
        Args: { p_nombre: string; p_periodo_id?: string }
        Returns: Json
      }
      eliminar_frasco: { Args: { p_id: string }; Returns: undefined }
      eliminar_inversion: { Args: { p_id: string }; Returns: undefined }
      estado_de_periodo: {
        Args: { p_periodo_id: string }
        Returns: Database['public']['Enums']['estado_periodo']
      }
      fondos_inversion_por_convertir: {
        Args: never
        Returns: {
          aporte: number | null
          cargos: string[]
          nombre: string
          plantilla_id: string
          saldo: number
        }[]
      }
      fondos_por_convertir: {
        Args: never
        Returns: {
          aporte: number | null
          cargos: string[]
          fecha: string | null
          nombre: string
          plantilla_id: string
          saldo: number
          tope: number | null
        }[]
      }
      inicializar_periodo: {
        Args: { p_arrastrar_saldos?: boolean; p_periodo: string }
        Returns: string
      }
      liquidar_cuotas_tarjetas_periodo: { Args: { p_periodo: string }; Returns: number }
      liquidar_suscripciones_periodo: { Args: { p_periodo: string }; Returns: number }
      mes_actual: { Args: Record<PropertyKey, never>; Returns: string }
      monto_cuota: {
        Args: {
          p_cantidad: number
          p_desde: number
          p_monto_total: number
          p_numero: number
          p_saldo_recalculado: number
        }
        Returns: number
      }
      monto_cuota_teorico: {
        Args: { p_cantidad: number; p_monto_total: number; p_numero: number }
        Returns: number
      }
      reabrir_periodo: { Args: { p_periodo: string }; Returns: undefined }
      borrar_pago_deuda: { Args: { p_id: string }; Returns: undefined }
      corregir_deuda: {
        Args: { p_deuda_id: string; p_nota?: string; p_saldo: number }
        Returns: undefined
      }
      eliminar_deuda: { Args: { p_id: string }; Returns: undefined }
      pagar_deuda: {
        Args: {
          p_cotizacion?: number
          p_cuenta_id?: string
          p_deuda_id: string
          p_fondo_id?: string
          p_monto: number
          p_nota?: string
          p_periodo_id: string
          p_tipo_cotizacion?: string
        }
        Returns: string
      }
      mover_plata_frasco: {
        Args: {
          p_cotizacion?: number
          p_fondo_id?: string
          p_frasco_id: string
          p_monto: number
          p_nota?: string
          p_periodo_id: string
          p_tipo_cotizacion?: string
        }
        Returns: string
      }
      mover_plata_inversion: {
        Args: {
          p_cotizacion?: number
          p_fecha?: string
          p_fondo_id?: string
          p_inversion_id: string
          p_monto: number
          p_nota?: string
          p_periodo_id: string
          p_tipo_cotizacion?: string
        }
        Returns: string
      }
      recalcular_cuotas_pendientes: {
        Args: { p_compra_cuota_id: string; p_nuevo_saldo: number }
        Returns: undefined
      }
      registrar_compra_cuotas: {
        Args: {
          p_cantidad_cuotas: number
          p_categoria_plantilla_id?: string
          p_cotizacion?: number
          p_descripcion: string
          p_es_monto_variable?: boolean
          p_fecha_compra: string
          p_moneda?: string
          p_monto_original?: number
          p_monto_total: number
          p_primer_periodo_impacto?: string
          p_tarjeta_id: string
          p_tipo_cotizacion?: string
        }
        Returns: string
      }
      sincronizar_fondos_desde_plantilla: { Args: { p_periodo: string }; Returns: number }
      solo_desvincula_plantilla: { Args: { p_new: Json; p_old: Json }; Returns: boolean }
      suscripcion_aplica_en_periodo: {
        Args: {
          p_frecuencia: Database['public']['Enums']['frecuencia_suscripcion']
          p_mes_cobro_anual: number
          p_periodo: string
        }
        Returns: boolean
      }
      transferir_entre_fondos: {
        Args: {
          p_destino_id: string
          p_monto: number
          p_motivo?: string
          p_origen_id: string
          p_periodo_id: string
        }
        Returns: string
      }
    }
    Enums: {
      estado_periodo: 'borrador' | 'activo' | 'cerrado'
      frecuencia_suscripcion: 'MENSUAL' | 'BIMESTRAL' | 'TRIMESTRAL' | 'SEMESTRAL' | 'ANUAL'
      medio_pago: 'efectivo' | 'debito' | 'credito' | 'transferencia'
      tipo_fondo: 'gasto' | 'ahorro' | 'inversion' | 'deuda'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      estado_periodo: ['borrador', 'activo', 'cerrado'],
      frecuencia_suscripcion: ['MENSUAL', 'BIMESTRAL', 'TRIMESTRAL', 'SEMESTRAL', 'ANUAL'],
      medio_pago: ['efectivo', 'debito', 'credito', 'transferencia'],
      tipo_fondo: ['gasto', 'ahorro', 'inversion', 'deuda'],
    },
  },
} as const
