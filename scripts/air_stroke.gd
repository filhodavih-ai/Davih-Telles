class_name AirStroke
extends MeshInstance3D
## Uma pincelada 3D no ar (fita colorida), em coordenadas globais.

var pts: Array[Vector3] = []
var sides: Array[Vector3] = []
var cols: Array[Color] = []
var im := ImmediateMesh.new()


func _init() -> void:
	mesh = im
	top_level = true
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.roughness = 0.5
	m.emission_enabled = true
	m.emission = Color(0.12, 0.12, 0.12)
	material_override = m


func add_point(p: Vector3, side: Vector3, col: Color) -> void:
	if pts.size() > 0 and p.distance_to(pts[-1]) < 0.004:
		return
	pts.append(p)
	sides.append(side)
	cols.append(col)
	_rebuild()


func _rebuild() -> void:
	im.clear_surfaces()
	var n := pts.size()
	if n < 2:
		return
	im.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	for i in n:
		var t := minf(1.0, minf(i, n - 1 - i) / 4.0 + 0.35)
		var fwd := (pts[mini(i + 1, n - 1)] - pts[maxi(i - 1, 0)]).normalized()
		var nrm := fwd.cross(sides[i]).normalized()
		if nrm == Vector3.ZERO:
			nrm = Vector3.UP
		for s in [1.0, -1.0]:
			im.surface_set_color(cols[i])
			im.surface_set_normal(nrm)
			im.surface_add_vertex(pts[i] + sides[i] * t * s)
	im.surface_end()
