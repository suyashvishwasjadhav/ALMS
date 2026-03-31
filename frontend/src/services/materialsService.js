import api from './api';

export const materialsService = {
  listMaterials: (courseId) =>
    api.get('/materials/', { params: { course_id: courseId } }),

  uploadMaterial: (courseId, file, onUploadProgress) => {
    const formData = new FormData();
    formData.append('course_id', courseId);
    formData.append('file', file);
    return api.post('/materials/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
  },

  getMaterial: (id) =>
    api.get(`/materials/${id}/`),

  deleteMaterial: (id) =>
    api.delete(`/materials/${id}/`),

  getSummary: (id) =>
    api.get(`/materials/${id}/summary/`),

  askQuestion: (id, question, history = []) =>
    api.post(`/materials/${id}/ask/`, { question, history }),

  convertToPDF: (id) =>
    api.post(`/materials/${id}/convert/`, { target_format: 'pdf' }),
};
